/**
 * Server side of the ingest bot: takes extracted posts from the scraper,
 * re-verifies them, applies the quality + duplicate gates and stores them
 * through the same import engine the admin bulk upload uses.
 */
import { prisma } from "@/lib/prisma"
import { revalidatePublicContent } from "@/lib/cache"
import { revalidateJobsByIds } from "@/lib/revalidate-content"
import { writeAuditLog } from "@/lib/moderation"
import { importContent, REVALIDATE_KIND, type ContentModule, type RowOutcome } from "@/lib/bulk-upload/import"
import type { IngestPost } from "./schema"
import type { IngestKind } from "./types"
import { groundExtraction } from "./grounding"
import { assessQuality, type QualityReport } from "./quality"
import { autoApproveFromSettings, canAutoApprove } from "./policy"
import { getSeoSettingsSafe } from "@/lib/seo/settings"
import { passesGate } from "@/lib/seo/gate"
import { getBotSettings } from "./settings"
import { ENTITY_FOR_KIND } from "@/lib/agents/entities"
import { planFollowUps } from "@/lib/agents/follow-ups"
import { planJobChange } from "@/lib/agents/notice-changes"
import { recordCreated, unpublishPost, updatePost, type AgentRun } from "@/lib/agents/operator"
import { isApplicationPage, isDocumentUrl, linkWithRole, type LinkRole, type OfficialLink } from "@/lib/links/official-links"
import { linkEvidence } from "./grounding"
import { markReleased } from "@/lib/exams/releases"
import { matchJob, type JobCandidate } from "./match"
import { contentHash, jaccard, titleTokens, todayIST, urlHash } from "./normalize"

export const INGEST_BOT_EMAIL = "ingest-bot@chayanjobs.internal"

export type ItemStatus = "POSTED" | "SKIPPED" | "DUPLICATE" | "FAILED"

export interface ItemResult {
  sourceUrl: string
  status: ItemStatus
  reason?: string
  entityId?: string
  slug?: string
  moderation?: "APPROVED" | "PENDING"
  quality?: number
}

/**
 * The bot account that owns ingested posts. Role ADMIN so its posts land in the
 * existing super-admin review queue (which lists ADMIN uploads). It has no
 * password and no OAuth account on a non-routable domain, so nobody can sign in as it.
 */
export async function ensureBotUser(): Promise<string> {
  const user = await prisma.user.upsert({
    where: { email: INGEST_BOT_EMAIL },
    update: { role: "ADMIN", password: null },
    create: { email: INGEST_BOT_EMAIL, name: "ChayanJobs Ingest Bot", role: "ADMIN" },
    select: { id: true },
  })
  return user.id
}

/** Of the given URLs, those not yet processed (failed ones are retried up to 3 times). */
export async function filterUnseen(urls: string[]): Promise<string[]> {
  const byHash = new Map(urls.map((u) => [urlHash(u), u]))
  const rows = await prisma.ingestItem.findMany({
    where: { urlHash: { in: [...byHash.keys()] } },
    select: { urlHash: true, status: true, attempts: true },
  })
  const done = new Set(rows.filter((r) => r.status !== "FAILED" || r.attempts >= 3).map((r) => r.urlHash))
  return [...byHash.entries()].filter(([h]) => !done.has(h)).map(([, u]) => u)
}

function locationLabel(p: IngestPost): string {
  if (p.level === "DISTRICT" && p.district && p.state) return `${p.district}, ${p.state}`
  if (p.level === "STATE" && p.state) return p.state
  return "All India"
}

/** Two rows may share a label ("Exam"); the second one keeps its own entry. */
function datesByLabel(rows: { label: string; date: string }[]): Record<string, string> {
  const dates: Record<string, string> = {}
  for (const { label, date } of rows) {
    if (dates[label] === date) continue
    const taken = Object.keys(dates).filter((key) => key === label || key.startsWith(`${label} (`)).length
    dates[taken ? `${label} (${taken + 1})` : label] = date
  }
  return dates
}

function officialLinksFor({ officialNotification }: IngestPost, { kind, applyLink, officialLinks }: IngestPost["extraction"]): OfficialLink[] {
  const links = officialLinks.filter((link) => link.role !== "apply" || isApplicationPage(link.url))
  const add = (role: LinkRole, url: string) => {
    if (!links.some((link) => link.url === url)) links.push({ role, label: "", url })
  }
  if (isApplicationPage(applyLink)) add(kind === "admissions" ? "admission" : "apply", applyLink)
  if (isDocumentUrl(applyLink) && applyLink) add("application-form", applyLink)
  add("notification", officialNotification)
  return links
}

/** Maps a verified extraction onto the bulk-upload row keys of its module. */
export function toImportRow(p: IngestPost, ex: IngestPost["extraction"], category: string, today: string): Record<string, unknown> {
  const common = {
    officialNotification: p.officialNotification,
    officialLinks: officialLinksFor(p, ex),
    title: ex.title,
    department: ex.department,
    category,
    status: "PUBLISHED",
  }
  const dates = ex.importantDates?.length ? datesByLabel(ex.importantDates) : null
  const links = officialLinksFor(p, ex)
  const exactPage = (role: LinkRole) => linkWithRole(links, role)?.url
  switch (ex.kind) {
    case "jobs":
      return {
        ...common,
        status: ex.startDate && ex.startDate > today ? "UPCOMING" : "ACTIVE",
        jobLevel: p.level,
        state: p.level === "CENTRAL" ? undefined : p.state ?? undefined,
        district: p.level === "DISTRICT" ? p.district ?? undefined : undefined,
        location: locationLabel(p),
        advertisementNo: ex.advertisementNo,
        totalVacancies: ex.totalVacancies,
        salary: ex.salary,
        ageLimit: ex.ageLimit,
        ageRelaxation: ex.ageRelaxation,
        education: ex.education,
        experience: ex.experience,
        selectionProcess: ex.selectionProcess,
        applicationFee: ex.applicationFee,
        documentsRequired: ex.documentsRequired,
        howToApply: ex.howToApply,
        importantDates: dates,
        officialNotification: exactPage("notification") ?? null,
        officialWebsite: ex.officialWebsite,
        applyLink: isApplicationPage(ex.applyLink) ? ex.applyLink : null,
        applyMode: ex.applyMode,
        applicationEmail: ex.applicationEmail,
        vacancyDetails: ex.vacancies,
        startDate: ex.startDate,
        lastDate: ex.lastDate,
        summary: ex.summary,
      }
    case "results":
      return { ...common, description: ex.summary, pdfUrl: exactPage("result") ?? p.officialNotification, resultDate: ex.resultDate }
    case "admit-cards":
      return { ...common, description: ex.summary, downloadUrl: exactPage("admit-card"), examDate: ex.examDate }
    case "answer-keys":
      return { ...common, description: ex.summary, pdfUrl: exactPage("answer-key") ?? p.officialNotification }
    case "admissions":
      return {
        ...common,
        description: ex.summary,
        applicationFee: ex.applicationFee,
        startDate: ex.startDate,
        lastDate: ex.lastDate,
        pdfUrl: p.officialNotification,
      }
    case "syllabus":
      return { ...common, description: ex.summary, pdfUrl: exactPage("syllabus") ?? p.officialNotification }
    default:
      return common
  }
}

/** Picks an existing category (never invents one) so the taxonomy stays clean. */
export function resolveCategory(wanted: string | null, level: IngestPost["level"], existing: string[]): string | null {
  const lower = new Map(existing.map((c) => [c.trim().toLowerCase(), c]))
  if (wanted && lower.has(wanted.trim().toLowerCase())) return lower.get(wanted.trim().toLowerCase())!
  const fallback = level === "CENTRAL" ? ["central govt", "central government"] : ["state govt", "state government"]
  for (const f of fallback) if (lower.has(f)) return lower.get(f)!
  return existing[0] ?? null
}

interface Prepared {
  index: number
  post: IngestPost
  kind: IngestKind
  row: Record<string, unknown>
  hash: string
  quality: QualityReport
}

const RECENT_DAYS = 120

async function recentTitles(kind: IngestKind): Promise<Set<string>[]> {
  const since = new Date(Date.now() - RECENT_DAYS * 86400_000)
  const where = { createdAt: { gte: since } }
  const select = { title: true } as const
  const rows =
    kind === "jobs" ? await prisma.job.findMany({ where, select, take: 5000 })
    : kind === "results" ? await prisma.result.findMany({ where, select, take: 5000 })
    : kind === "admit-cards" ? await prisma.admitCard.findMany({ where, select, take: 5000 })
    : kind === "answer-keys" ? await prisma.answerKey.findMany({ where, select, take: 5000 })
    : kind === "admissions" ? await prisma.admission.findMany({ where, select, take: 5000 })
    : await prisma.syllabus.findMany({ where, select, take: 5000 })
  return rows.map((r) => titleTokens(r.title))
}

/** Near-identical title already published recently ⇒ duplicate page. */
export const NEAR_DUPLICATE_THRESHOLD = 0.88

export async function ingestBatch(posts: IngestPost[], now: Date = new Date(), runId?: string): Promise<ItemResult[]> {
  const today = todayIST(now)
  const run: AgentRun = { runId: runId ?? `ingest:${now.toISOString()}`, agent: "notice-desk" }
  const results: ItemResult[] = posts.map((p) => ({ sourceUrl: p.sourceUrl, status: "FAILED" as ItemStatus }))
  const meta: { hash?: string; quality?: QualityReport; kind?: string; entityId?: string; auto?: boolean }[] = posts.map(() => ({}))

  const [botId, categories] = await Promise.all([
    ensureBotUser(),
    prisma.category.findMany({ select: { name: true } }).then((r) => r.map((c) => c.name)),
  ])
  const cfg = autoApproveFromSettings(await getBotSettings())
  // SEO quality gate (Admin → SEO → Settings): auto-approved posts must also reach the minimum SEO score.
  const seo = await getSeoSettingsSafe()
  const seoGate = { enabled: seo.qualityGateEnabled, minScore: seo.qualityGateMinScore }
  const startOfDay = new Date(`${today}T00:00:00+05:30`)
  let approvedToday = cfg.enabled ? await prisma.ingestItem.count({ where: { autoApproved: true, createdAt: { gte: startOfDay } } }) : 0

  // 1. Verify + score every post.
  const prepared: Prepared[] = []
  const batchHashes = new Set<string>()
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i]
    if (p.extraction.kind === "irrelevant") {
      results[i] = { sourceUrl: p.sourceUrl, status: "SKIPPED", reason: "not a recruitment / exam notice" }
      meta[i].kind = "irrelevant"
      continue
    }
    const kind = p.extraction.kind
    const grounded = p.sourceText.trim().length >= 200
    const g = grounded ? groundExtraction(p.extraction, p.sourceText, p.links) : { extraction: p.extraction, dropped: [], verifiedRatio: 0 }
    const ex = g.extraction
    const quality = assessQuality(
      {
        kind,
        title: ex.title,
        department: ex.department,
        summary: ex.summary,
        lastDate: ex.lastDate,
        officialNotification: p.officialNotification,
        applyLink: ex.applyLink,
        officialWebsite: ex.officialWebsite,
        allowHosts: p.allowHosts,
        facts: { ...ex, importantDates: ex.importantDates ?? undefined },
        otherDates: [ex.startDate, ex.examDate, ex.resultDate],
        sourceText: p.sourceText,
        grounded,
        verifiedRatio: g.verifiedRatio,
        llmConfidence: ex.confidence,
        confirmed: p.confirmed,
        applyLinkEvidenced: ex.applyLink !== null && linkEvidence(p.sourceText, p.links)(ex.applyLink),
      },
      today,
    )
    meta[i].quality = quality
    meta[i].kind = kind
    if (quality.reject) {
      results[i] = { sourceUrl: p.sourceUrl, status: "SKIPPED", reason: quality.reject, quality: quality.score }
      continue
    }
    if (kind === "jobs" && ex.noticeType !== "new") {
      const outcome = p.confirmed ? await changePublishedJob(run, p, ex, today) : { status: "SKIPPED" as const, reason: `${ex.noticeType} notice not confirmed by a second reading` }
      results[i] = { sourceUrl: p.sourceUrl, quality: quality.score, ...outcome }
      meta[i].entityId = outcome.entityId
      continue
    }
    const category = resolveCategory(ex.category, p.level, categories)
    if (!category) {
      results[i] = { sourceUrl: p.sourceUrl, status: "FAILED", reason: "no categories exist yet - seed the database first" }
      continue
    }
    const hash = contentHash({ kind, department: ex.department, advertisementNo: ex.advertisementNo, title: ex.title!, lastDate: ex.lastDate })
    meta[i].hash = hash
    if (batchHashes.has(hash)) {
      results[i] = { sourceUrl: p.sourceUrl, status: "DUPLICATE", reason: "same notice twice in one batch" }
      continue
    }
    batchHashes.add(hash)
    prepared.push({ index: i, post: p, kind, row: toImportRow(p, ex, category, today), hash, quality })
  }

  // 2. Cross-source duplicates: same fingerprint already posted, or near-identical recent title.
  if (prepared.length) {
    const hits = await prisma.ingestItem.findMany({
      where: { contentHash: { in: prepared.map((x) => x.hash) }, status: "POSTED" },
      select: { contentHash: true },
    })
    const posted = new Set(hits.map((h) => h.contentHash))
    const titleCache = new Map<IngestKind, Set<string>[]>()
    for (const x of [...prepared]) {
      let reason: string | null = posted.has(x.hash) ? "already published from another source" : null
      if (!reason) {
        if (!titleCache.has(x.kind)) titleCache.set(x.kind, await recentTitles(x.kind))
        const mine = titleTokens(String(x.row.title))
        if (titleCache.get(x.kind)!.some((t) => jaccard(mine, t) >= NEAR_DUPLICATE_THRESHOLD)) reason = "near-identical post already exists"
      }
      if (reason) {
        results[x.index] = { sourceUrl: x.post.sourceUrl, status: "DUPLICATE", reason }
        prepared.splice(prepared.indexOf(x), 1)
      }
    }
  }

  await linkToJobs(prepared)

  // 3. Insert through the shared import engine, one call per module.
  const byKind = new Map<IngestKind, Prepared[]>()
  for (const x of prepared) byKind.set(x.kind, [...(byKind.get(x.kind) ?? []), x])
  const touched = new Set<IngestKind>()
  const approvedJobIds: string[] = []

  for (const [kind, group] of byKind) {
    const decisions = group.map((x) => {
      const auto = x.post.confirmed && canAutoApprove(x.quality, cfg, approvedToday) && passesGate(kind, x.row, seoGate)
      if (auto) approvedToday++
      return auto ? ("APPROVED" as const) : ("PENDING" as const)
    })
    const counters = { newDepartments: 0, newCategories: 0 }
    await importContent(kind as ContentModule, group.map((x) => x.row), botId, counters, {
      moderation: (_row, i) => decisions[i],
      onRow: (i: number, outcome: RowOutcome) => {
        const x = group[i]
        if (outcome.status === "created") {
          results[x.index] = { sourceUrl: x.post.sourceUrl, status: "POSTED", entityId: outcome.id, slug: outcome.slug, moderation: decisions[i], quality: x.quality.score }
          meta[x.index].entityId = outcome.id
          meta[x.index].auto = decisions[i] === "APPROVED"
          if (decisions[i] === "APPROVED") {
            touched.add(kind)
            if (kind === "jobs") approvedJobIds.push(outcome.id)
          }
        } else if (outcome.status === "duplicate") {
          results[x.index] = { sourceUrl: x.post.sourceUrl, status: "DUPLICATE", reason: "same title or slug already exists" }
        } else {
          results[x.index] = { sourceUrl: x.post.sourceUrl, status: "FAILED", reason: outcome.message.slice(0, 300) }
        }
      },
    })
  }

  await afterPublishing(run, prepared, results, now)

  // 4. Remember every URL (dedupe for the next run + audit trail for reviewers).
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i]
    const r = results[i]
    const m = meta[i]
    const data = {
      sourceId: p.sourceId,
      url: p.sourceUrl,
      contentHash: m.hash ?? null,
      kind: m.kind ?? p.extraction.kind,
      status: r.status,
      reason: r.reason?.slice(0, 500) ?? (r.moderation === "PENDING" && !p.confirmed ? "not confirmed by a second reading" : null) ?? (m.quality?.flags.length ? m.quality.flags.join("; ").slice(0, 500) : null),
      entityType: r.status === "POSTED" ? ENTITY_FOR_KIND[p.extraction.kind as IngestKind] : null,
      entityId: m.entityId ?? null,
      confidence: m.quality?.confidence ?? null,
      quality: m.quality?.score ?? null,
      autoApproved: Boolean(m.auto),
    }
    await prisma.ingestItem.upsert({
      where: { urlHash: urlHash(p.sourceUrl) },
      create: { ...data, urlHash: urlHash(p.sourceUrl) },
      update: { ...data, attempts: { increment: 1 } },
    })
  }

  for (const kind of touched) {
    try {
      if (kind === "jobs") await revalidateJobsByIds(approvedJobIds)
      else revalidatePublicContent(REVALIDATE_KIND[kind as ContentModule])
    } catch (error) { console.error("[ingest/service] revalidateJobsByIds failed:", error) }
  }

  const count = (s: ItemStatus) => results.filter((r) => r.status === s).length
  await writeAuditLog({
    action: "BULK_CREATE",
    entity: "IngestBatch",
    entityId: "ingest-bot",
    userId: botId,
    details: `Ingest batch: posted=${count("POSTED")} duplicate=${count("DUPLICATE")} skipped=${count("SKIPPED")} failed=${count("FAILED")}`,
  })
  return results
}

const CANDIDATE_DAYS = 540
const LINKED_KINDS: IngestKind[] = ["results", "admit-cards", "answer-keys", "syllabus"]

async function jobCandidates(department: string | null, advertisementNo: string | null): Promise<JobCandidate[]> {
  const sameIssuer = department ? [{ department: { name: { equals: department, mode: "insensitive" as const } } }] : []
  const sameNumber = advertisementNo ? [{ advertisementNo: { equals: advertisementNo, mode: "insensitive" as const } }] : []
  const anyOf = [...sameIssuer, ...sameNumber]
  if (!anyOf.length) return []
  const jobs = await prisma.job.findMany({
    where: { moderation: "APPROVED", createdAt: { gte: new Date(Date.now() - CANDIDATE_DAYS * 86_400_000) }, OR: anyOf },
    select: { id: true, title: true, advertisementNo: true, department: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 300,
  })
  return jobs.map((job) => ({ ...job, department: job.department.name }))
}

async function findJobFor({ title, department, advertisementNo }: IngestPost["extraction"]): Promise<string | null> {
  return title ? matchJob({ title, advertisementNo, department }, await jobCandidates(department, advertisementNo)) : null
}

type ChangeOutcome = Pick<ItemResult, "status" | "reason" | "entityId" | "moderation">

/** Extensions, corrections and withdrawals change the original job instead of creating a second one. */
async function changePublishedJob(run: AgentRun, post: IngestPost, extraction: IngestPost["extraction"], today: string): Promise<ChangeOutcome> {
  const jobId = await findJobFor(extraction)
  if (!jobId) return { status: "SKIPPED", reason: `${extraction.noticeType} notice: the job it belongs to was not found` }
  const ref = { entity: "Job", id: jobId } as const
  if (extraction.noticeType === "withdrawal") {
    await unpublishPost(run, ref, `Withdrawn by the department: ${post.sourceUrl}`)
    return { status: "POSTED", reason: "job unpublished: recruitment withdrawn", entityId: jobId, moderation: "APPROVED" }
  }
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } })
  const plan = planJobChange(job, extraction, post.officialNotification, today)
  if (!plan) return { status: "SKIPPED", reason: "correction changes nothing we show", entityId: jobId }
  await updatePost(run, ref, plan.changes, `${plan.summary} Source: ${post.sourceUrl}`)
  await prisma.jobUpdate.create({ data: { jobId, summary: plan.summary, sourceUrl: post.officialNotification } })
  return { status: "POSTED", reason: `updated: ${plan.summary}`, entityId: jobId, moderation: "APPROVED" }
}

async function linkToJobs(prepared: Prepared[]): Promise<void> {
  for (const { kind, post, row } of prepared) {
    if (LINKED_KINDS.includes(kind)) row.jobId = await findJobFor(post.extraction)
  }
}

const STAGE_DONE_BY: Partial<Record<IngestKind, "ADMIT_CARD" | "ANSWER_KEY" | "RESULT">> = { "admit-cards": "ADMIT_CARD", "answer-keys": "ANSWER_KEY", results: "RESULT" }

async function afterPublishing(run: AgentRun, prepared: Prepared[], results: ItemResult[], now: Date): Promise<void> {
  for (const { index, kind, post, row } of prepared) {
    const { status, moderation, entityId, slug } = results[index]
    if (status !== "POSTED" || moderation !== "APPROVED" || !entityId) continue
    await recordCreated(run, { entity: ENTITY_FOR_KIND[kind], id: entityId }, slug ?? "", `Published from ${post.sourceUrl}`)
    if (kind === "jobs") await openFollowUps(entityId, post, row, now)
    await markReleased({ kind, title: String(row.title), url: String(row.pdfUrl ?? row.downloadUrl ?? post.officialNotification) }, now)
    const stage = STAGE_DONE_BY[kind]
    if (stage && row.jobId) await prisma.followUpWatch.updateMany({ where: { jobId: String(row.jobId), stage, doneAt: null }, data: { doneAt: now } })
  }
}

async function openFollowUps(jobId: string, { sourceId, extraction }: IngestPost, row: Record<string, unknown>, now: Date): Promise<void> {
  const day = (value: string | null) => (value ? new Date(`${value}T00:00:00.000Z`) : null)
  const plans = planFollowUps(
    { startDate: day(extraction.startDate), lastDate: day(extraction.lastDate), examDate: day(extraction.examDate), hasApplyLink: Boolean(row.applyLink), appliesOnline: extraction.applyMode === "ONLINE" },
    now,
  )
  await prisma.followUpWatch.createMany({ data: plans.map((plan) => ({ ...plan, jobId, sourceId })), skipDuplicates: true })
}
