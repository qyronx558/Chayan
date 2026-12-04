import { createHash, randomUUID } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { auditDoc, markDuplicateTitles } from "./audit"
import { buildDoc, loadBases, type Override } from "./entities"
import { sourceCaseSql } from "./referrers"
import { getSeoSettings, recordSeoState } from "./settings"
import { SEO_ENTITY_TYPES, type AuditResult, type SeoDoc, type SeoEntityType } from "./types"

/**
 * The SEO scan: audits every public page and stores the result in SeoPage.
 *
 * Neon budget rules (docs/neon-compute-budget.md): reads go first in a few large
 * selects, nothing is queried between slow steps, unchanged rows are skipped by
 * hash, and the writes go out as multi-row INSERT … ON CONFLICT statements.
 */

const WRITE_CHUNK = 250
const TABLE: Record<SeoEntityType, string> = {
  JOB: "Job",
  PRIVATE_JOB: "PrivateJob",
  RESULT: "Result",
  ADMIT_CARD: "AdmitCard",
  ANSWER_KEY: "AnswerKey",
  ADMISSION: "Admission",
  SYLLABUS: "Syllabus",
  BLOG: "BlogPost",
}

export interface ScanOptions {
  mode: "full" | "incremental"
  /** Hard cap across all types (API "run now" keeps it small to fit a 60s function). */
  maxDocs?: number
  types?: SeoEntityType[]
  log?: (msg: string) => void
}

export interface ScanResult {
  at: string
  mode: "full" | "incremental"
  scanned: number
  written: number
  unchanged: number
  removed: number
  duplicates: number
  byType: Record<string, number>
  avgSeo: number
  avgAi: number
  critical: number
  capped: boolean
  durationMs: number
}

interface Row {
  doc: SeoDoc
  audit: AuditResult
}

function hashRow(doc: SeoDoc, audit: AuditResult): string {
  return createHash("sha1")
    .update(JSON.stringify([doc.path, doc.title, doc.live, audit.seoScore, audit.aiScore, audit.issues.map((i) => i.rule + i.message)]))
    .digest("hex")
    .slice(0, 20)
}

async function loadOverrides(): Promise<Map<string, Override>> {
  const rows = await prisma.seoPage.findMany({
    where: { overriddenAt: { not: null } },
    select: { entityType: true, entityId: true, metaTitle: true, metaDescription: true, focusKeyword: true, noindex: true, tldr: true, faq: true },
  })
  return new Map(rows.map((r) => [`${r.entityType}:${r.entityId}`, r]))
}

/** Private jobs are too many to audit all: the most viewed live ones, plus everything with an override. */
async function privateJobIds(limit: number, since: Date | null): Promise<string[]> {
  if (limit <= 0) return []
  const [top, overridden] = await Promise.all([
    prisma.privateJob.findMany({
      where: { status: "ACTIVE", moderation: "APPROVED", ...(since ? { updatedAt: { gt: since } } : {}) },
      orderBy: [{ views: "desc" }, { createdAt: "desc" }],
      take: limit,
      select: { id: true },
    }),
    prisma.seoPage.findMany({ where: { entityType: "PRIVATE_JOB", overriddenAt: { not: null } }, select: { entityId: true } }),
  ])
  return [...new Set([...top.map((r) => r.id), ...overridden.map((r) => r.entityId)])]
}

async function writeRows(rows: Row[], now: Date): Promise<void> {
  for (let i = 0; i < rows.length; i += WRITE_CHUNK) {
    const chunk = rows.slice(i, i + WRITE_CHUNK)
    const values = chunk.map(({ doc, audit }) =>
      Prisma.sql`(${randomUUID()}, ${doc.type}, ${doc.id}, ${doc.path}, ${doc.title.slice(0, 500)}, ${doc.live}, ${audit.seoScore}, ${audit.aiScore}, ${JSON.stringify(audit.issues)}::jsonb, ${audit.issues.length}, ${audit.criticalCount}, ${hashRow(doc, audit)}, ${doc.updatedAt}, ${now}, ${now}, ${now})`
    )
    await prisma.$executeRaw`
      INSERT INTO "SeoPage" ("id","entityType","entityId","path","title","live","seoScore","aiScore","issues","issueCount","criticalCount","contentHash","contentAt","auditedAt","createdAt","updatedAt")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("entityType","entityId") DO UPDATE SET
        "path" = EXCLUDED."path", "title" = EXCLUDED."title", "live" = EXCLUDED."live",
        "seoScore" = EXCLUDED."seoScore", "aiScore" = EXCLUDED."aiScore", "issues" = EXCLUDED."issues",
        "issueCount" = EXCLUDED."issueCount", "criticalCount" = EXCLUDED."criticalCount",
        "contentHash" = EXCLUDED."contentHash", "contentAt" = EXCLUDED."contentAt",
        "auditedAt" = EXCLUDED."auditedAt", "updatedAt" = EXCLUDED."updatedAt"`
  }
}

/** Drops rows whose content is gone and marks closed private jobs not live (full scans only). */
async function pruneRows(types: SeoEntityType[]): Promise<number> {
  let removed = 0
  for (const t of types) {
    removed += await prisma.$executeRawUnsafe(
      `DELETE FROM "SeoPage" s WHERE s."entityType" = $1 AND NOT EXISTS (SELECT 1 FROM "${TABLE[t]}" x WHERE x."id" = s."entityId")`,
      t
    )
  }
  if (types.includes("PRIVATE_JOB")) {
    await prisma.$executeRawUnsafe(
      `UPDATE "SeoPage" s SET "live" = false WHERE s."entityType" = 'PRIVATE_JOB' AND s."live" = true AND NOT EXISTS (SELECT 1 FROM "PrivateJob" p WHERE p."id" = s."entityId" AND p."status" = 'ACTIVE' AND p."moderation" = 'APPROVED')`
    )
    // Closed private jobs nobody customised are not worth keeping.
    removed += await prisma.$executeRawUnsafe(`DELETE FROM "SeoPage" WHERE "entityType" = 'PRIVATE_JOB' AND "live" = false AND "overriddenAt" IS NULL`)
  }
  return removed
}

export async function runSeoScan(opts: ScanOptions): Promise<ScanResult> {
  const started = Date.now()
  const log = opts.log ?? (() => {})
  const settings = await getSeoSettings()
  if (!settings.migrated) throw Object.assign(new Error("SEO tables are missing"), { code: "P2021" })
  const since = opts.mode === "incremental" ? settings.lastScanAt : null
  const types = opts.types ?? [...SEO_ENTITY_TYPES]
  const maxDocs = opts.maxDocs ?? Number.MAX_SAFE_INTEGER
  const now = new Date()

  // 1. Reads, all up front.
  const [overrides, existing] = await Promise.all([
    loadOverrides(),
    prisma.seoPage.findMany({ select: { entityType: true, entityId: true, contentHash: true } }),
  ])
  const known = new Map(existing.map((e) => [`${e.entityType}:${e.entityId}`, e.contentHash]))

  const rows: Row[] = []
  const byType: Record<string, number> = {}
  let capped = false
  for (const type of types) {
    if (rows.length >= maxDocs) {
      capped = true
      break
    }
    const left = maxDocs - rows.length
    const ids = type === "PRIVATE_JOB" ? await privateJobIds(Math.min(settings.privateJobLimit, left), since) : undefined
    if (ids && !ids.length) continue
    let n = 0
    for await (const batch of loadBases(type, { since, limit: ids ? ids.length : left, ids })) {
      for (const base of batch) {
        const doc = buildDoc(base, overrides.get(`${type}:${base.id}`), settings.templates)
        rows.push({ doc, audit: auditDoc(doc, now) })
        n++
      }
      if (rows.length >= maxDocs) {
        capped = true
        break
      }
    }
    byType[type] = n
    log(`audited ${n} ${type}`)
  }

  // 2. Cross-page checks (full scans see the whole site; incremental ones only the batch).
  const duplicates = markDuplicateTitles(rows)

  // 3. Writes, skipping rows whose audit did not change.
  const changed = rows.filter(({ doc, audit }) => known.get(`${doc.type}:${doc.id}`) !== hashRow(doc, audit))
  await writeRows(changed, now)
  const removed = opts.mode === "full" && !capped ? await pruneRows(types) : 0
  log(`wrote ${changed.length}, unchanged ${rows.length - changed.length}, removed ${removed}`)

  const live = rows.filter((r) => r.doc.live)
  const avg = (f: (r: Row) => number) => (live.length ? Math.round(live.reduce((s, r) => s + f(r), 0) / live.length) : 0)
  const result: ScanResult = {
    at: now.toISOString(),
    mode: opts.mode,
    scanned: rows.length,
    written: changed.length,
    unchanged: rows.length - changed.length,
    removed,
    duplicates,
    byType,
    avgSeo: avg((r) => r.audit.seoScore),
    avgAi: avg((r) => r.audit.aiScore),
    critical: live.filter((r) => r.audit.criticalCount > 0).length,
    capped,
    durationMs: Date.now() - started,
  }
  await recordSeoState({ lastScanAt: now, lastScanResult: result as unknown as Prisma.InputJsonValue })
  return result
}

/**
 * Prisma stores DateTime as UTC in "timestamp without time zone", so every SQL time
 * window compares against now() in UTC (plain now() would shift by the session zone).
 *
 * Traffic snapshot from PageViewEvent (humans, last 7 days) in two SQL statements:
 * aggregation and classification happen in Postgres, nothing is loaded into Node.
 */
export async function refreshTraffic(): Promise<{ updated: number; reset: number }> {
  const src = sourceCaseSql()
  const agg = `
    SELECT "path" AS p,
      count(*) FILTER (WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - interval '24 hours')::int AS v24,
      count(*)::int AS v7,
      count(*) FILTER (WHERE src = 'search')::int AS vs,
      count(*) FILTER (WHERE src = 'ai')::int AS va,
      count(*) FILTER (WHERE src = 'social')::int AS vo
    FROM (SELECT "path", "createdAt", ${src} AS src FROM "PageViewEvent"
          WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - interval '7 days' AND "userAgentClass" = 'human') e
    GROUP BY 1`
  const updated = await prisma.$executeRawUnsafe(`
    WITH agg AS (${agg})
    UPDATE "SeoPage" s SET
      "views24h" = agg.v24, "views7d" = agg.v7,
      "velocity" = round((agg.v24 / GREATEST((agg.v7 - agg.v24) / 6.0, 1))::numeric, 2)::float8,
      "searchVisits7d" = agg.vs, "aiVisits7d" = agg.va, "socialVisits7d" = agg.vo
    FROM agg WHERE s."path" = agg.p
      AND (s."views24h", s."views7d", s."searchVisits7d", s."aiVisits7d", s."socialVisits7d") IS DISTINCT FROM (agg.v24, agg.v7, agg.vs, agg.va, agg.vo)`)
  const reset = await prisma.$executeRawUnsafe(`
    UPDATE "SeoPage" s SET "views24h" = 0, "views7d" = 0, "velocity" = 0, "searchVisits7d" = 0, "aiVisits7d" = 0, "socialVisits7d" = 0
    WHERE s."views7d" > 0 AND NOT EXISTS (
      SELECT 1 FROM "PageViewEvent" e WHERE e."path" = s."path"
        AND e."createdAt" >= (now() AT TIME ZONE 'utc') - interval '7 days' AND e."userAgentClass" = 'human')`)
  return { updated, reset }
}
