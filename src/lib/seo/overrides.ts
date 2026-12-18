import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache"
import { revalidatePublicContent } from "@/lib/cache"
import { auditDoc } from "./audit"
import { loadOne, type Override } from "./entities"
import { pingIndexNow } from "./indexnow"
import { getSeoSettings } from "./settings"
import { SEO_CONTENT_KIND, type SeoEntityType } from "./types"
import { seoAudit } from "./api"
import { UserFacingError } from "@/lib/user-facing-error"
import { logAndReturn } from "@/lib/log-fallback"

/** Per-page SEO overrides: save, reset, revert. Each change re-audits the page, revalidates it and pings IndexNow. */

const text = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null))

export const overridePatchSchema = z
  .object({
    metaTitle: text(120),
    metaDescription: text(320),
    focusKeyword: text(120),
    canonical: z.url().max(500).nullable().or(z.literal("").transform(() => null)),
    noindex: z.boolean(),
    ogImage: z.url().max(1000).nullable().or(z.literal("").transform(() => null)),
    tldr: text(1000),
    faq: z.array(z.object({ q: z.string().trim().min(3).max(240), a: z.string().trim().min(2).max(800) })).max(12).nullable(),
    /** Internal "Related" links (SEO autopilot). Site paths only. */
    relatedLinks: z.array(z.object({ path: z.string().trim().regex(/^\/[^\s]*$/, "Related links must be site paths").max(300), title: z.string().trim().min(2).max(240) })).max(12).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update")

export type OverridePatch = z.infer<typeof overridePatchSchema>

export const OVERRIDE_FIELDS = ["metaTitle", "metaDescription", "focusKeyword", "canonical", "noindex", "ogImage", "tldr", "faq", "relatedLinks"] as const

type OverrideRow = Pick<Prisma.SeoPageGetPayload<object>, (typeof OVERRIDE_FIELDS)[number]>

function pickOverrides(row: Partial<OverrideRow> | null): Partial<OverrideRow> {
  const out: Partial<OverrideRow> = {}
  if (!row) return out
  for (const f of OVERRIDE_FIELDS) (out as Record<string, unknown>)[f] = (row as Record<string, unknown>)[f] ?? (f === "noindex" ? false : null)
  return out
}

function hasAnyOverride(o: Partial<OverrideRow>): boolean {
  return OVERRIDE_FIELDS.some((f) => (f === "noindex" ? o.noindex === true : o[f] !== null && o[f] !== undefined && !(Array.isArray(o[f]) && (o[f] as unknown[]).length === 0)))
}

export async function savePageOverride(type: SeoEntityType, id: string, patch: OverridePatch, userId?: string, action = "SEO_OVERRIDE") {
  const settings = await getSeoSettings()
  const before = await prisma.seoPage.findUnique({ where: { entityType_entityId: { entityType: type, entityId: id } } })
  const merged = { ...pickOverrides(before), ...patch } as Partial<OverrideRow>
  const override: Override = {
    metaTitle: merged.metaTitle ?? null,
    metaDescription: merged.metaDescription ?? null,
    focusKeyword: merged.focusKeyword ?? null,
    noindex: merged.noindex ?? false,
    tldr: merged.tldr ?? null,
    faq: merged.faq ?? null,
  }
  const doc = await loadOne(type, id, settings.templates, override)
  if (!doc) throw Object.assign(new Error("Content not found"), { code: "P2025" })
  const audit = auditDoc(doc)
  const now = new Date()
  const data = {
    path: doc.path,
    title: doc.title.slice(0, 500),
    live: doc.live,
    ...patch,
    faq: patch.faq === undefined ? undefined : patch.faq === null || !patch.faq.length ? Prisma.DbNull : (patch.faq as Prisma.InputJsonValue),
    relatedLinks: patch.relatedLinks === undefined ? undefined : patch.relatedLinks === null || !patch.relatedLinks.length ? Prisma.DbNull : (patch.relatedLinks as Prisma.InputJsonValue),
    seoScore: audit.seoScore,
    aiScore: audit.aiScore,
    issues: audit.issues as unknown as Prisma.InputJsonValue,
    issueCount: audit.issues.length,
    criticalCount: audit.criticalCount,
    contentHash: null,
    auditedAt: now,
    overriddenAt: hasAnyOverride(merged) ? now : null,
    updatedById: userId ?? null,
  }
  const row = await prisma.seoPage.upsert({
    where: { entityType_entityId: { entityType: type, entityId: id } },
    create: { entityType: type, entityId: id, ...data },
    update: data,
  })
  revalidatePublicContent(SEO_CONTENT_KIND[type], doc.slug)
  if ("noindex" in patch) {
    for (const p of ["/sitemap.xml", "/news-sitemap.xml", "/llms.txt", "/llms-full.txt"]) {
      try {
        revalidatePath(p)
      } catch {
        // outside a request (scripts): nothing to revalidate
      }
    }
  }
  const ping = await pingIndexNow([doc.path]).catch(logAndReturn("seo/overrides", null))
  if (ping?.ok) await prisma.seoPage.update({ where: { id: row.id }, data: { lastPingedAt: now } })
  await seoAudit(action, "SeoPage", `${type}:${id}`, userId, { path: doc.path, before: pickOverrides(before), after: pickOverrides(row) })
  return { row, audit, doc }
}

export async function resetPageOverride(type: SeoEntityType, id: string, userId?: string) {
  const blank = { metaTitle: null, metaDescription: null, focusKeyword: null, canonical: null, noindex: false, ogImage: null, tldr: null, faq: null, relatedLinks: null }
  return savePageOverride(type, id, blank, userId, "SEO_RESET")
}

/** Restores the "before" state recorded in an activity-log entry. */
export async function revertChange(logId: string, userId?: string) {
  const log = await prisma.log.findUnique({ where: { id: logId } })
  if (!log || log.entity !== "SeoPage" || !log.details) throw new UserFacingError("This change cannot be reverted", 409)
  const [type, id] = log.entityId.split(":") as [SeoEntityType, string]
  const details = JSON.parse(log.details) as { before?: Partial<OverrideRow> }
  const parsed = overridePatchSchema.safeParse({ ...pickOverrides(null), ...(details.before ?? {}) })
  if (!parsed.success) throw new UserFacingError("Stored change is not valid any more", 409)
  return savePageOverride(type, id, parsed.data, userId, "SEO_REVERT")
}

export async function pageHistory(type: SeoEntityType, id: string, take = 20) {
  return prisma.log.findMany({
    where: { entity: "SeoPage", entityId: `${type}:${id}` },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, action: true, details: true, createdAt: true, user: { select: { name: true, email: true } } },
  })
}
