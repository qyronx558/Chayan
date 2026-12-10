import { prisma } from "@/lib/prisma"
import { revalidatePublicContent } from "@/lib/cache"
import { pingIndexNow } from "./indexnow"
import { MODEL } from "./entities"
import { SEO_CONTENT_KIND, seoPath, type SeoEntityType } from "./types"
import { UserFacingError } from "@/lib/user-facing-error"

/**
 * Central content operations: internal-link chain gaps, freshness queue, refresh
 * (touch + revalidate + IndexNow) and bulk actions. All bounded and on demand.
 */

const DAY = 86_400_000

/** Minimum title similarity for a suggested job link. */
export const LINK_MIN_SIMILARITY = 0.3

const years = (t: string) => new Set(t.match(/\b20\d\d\b/g) ?? [])

/** A suggestion is only safe when titles are similar and do not name different years (2025 result ≠ 2026 job). */
export function linkSuggestionOk(title: string, jobTitle: string | null, sim: number | null): boolean {
  if (!jobTitle || (sim ?? 0) < LINK_MIN_SIMILARITY) return false
  const a = years(title)
  const b = years(jobTitle)
  return !a.size || !b.size || [...a].some((y) => b.has(y))
}

/** Results / admit cards / answer keys / syllabus not linked to their job, with the best same-department match. */
export async function chainGaps(limitPerType = 15) {
  const rows = await prisma.$queryRawUnsafe<{ id: string; kind: string; title: string; slug: string; jobId: string | null; jobTitle: string | null; jobSlug: string | null; sim: number | null }[]>(
    `SELECT o."id", o.kind, o."title", o."slug", j."id" AS "jobId", j."title" AS "jobTitle", j."slug" AS "jobSlug", j.sim
     FROM (
       (SELECT "id", 'RESULT' AS kind, "title", "slug", "departmentId", "createdAt" FROM "Result" WHERE "jobId" IS NULL AND "moderation" = 'APPROVED' ORDER BY "createdAt" DESC LIMIT $1)
       UNION ALL
       (SELECT "id", 'ADMIT_CARD', "title", "slug", "departmentId", "createdAt" FROM "AdmitCard" WHERE "jobId" IS NULL AND "moderation" = 'APPROVED' ORDER BY "createdAt" DESC LIMIT $1)
       UNION ALL
       (SELECT "id", 'ANSWER_KEY', "title", "slug", "departmentId", "createdAt" FROM "AnswerKey" WHERE "jobId" IS NULL AND "moderation" = 'APPROVED' ORDER BY "createdAt" DESC LIMIT $1)
       UNION ALL
       (SELECT "id", 'SYLLABUS', "title", "slug", "departmentId", "createdAt" FROM "Syllabus" WHERE "jobId" IS NULL AND "moderation" = 'APPROVED' ORDER BY "createdAt" DESC LIMIT $1)
     ) o
     LEFT JOIN LATERAL (
       SELECT "id", "title", "slug", similarity("title", o."title")::float8 AS sim FROM "Job"
       WHERE "departmentId" = o."departmentId" AND "moderation" = 'APPROVED'
       ORDER BY similarity("title", o."title") DESC LIMIT 1
     ) j ON true
     ORDER BY o."createdAt" DESC`,
    limitPerType
  )
  return rows.map((r) => ({ ...r, suggest: linkSuggestionOk(r.title, r.jobTitle, r.sim) }))
}

const LINKABLE = { RESULT: "result", ADMIT_CARD: "admitCard", ANSWER_KEY: "answerKey", SYLLABUS: "syllabus" } as const

export async function linkToJob(kind: keyof typeof LINKABLE, id: string, jobId: string) {
  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true, slug: true } })
  if (!job) throw new UserFacingError("Job not found", 404)
  const model = prisma[LINKABLE[kind]] as unknown as { update: (a: unknown) => Promise<{ slug: string }> }
  const row = await model.update({ where: { id }, data: { jobId }, select: { slug: true } })
  revalidatePublicContent(SEO_CONTENT_KIND[kind], row.slug)
  revalidatePublicContent("job", job.slug)
  return { slug: row.slug }
}

/** Freshness queue: expired-but-indexable pages and well-visited pages that have not changed for a long time. */
export async function freshnessQueue(limit = 40) {
  const [expired, stale] = await Promise.all([
    prisma.$queryRawUnsafe<{ id: string; entityType: string; entityId: string; path: string; title: string; views7d: number; gscImpressions: number; contentAt: Date | null }[]>(
      `SELECT "id", "entityType", "entityId", "path", "title", "views7d", "gscImpressions", "contentAt" FROM "SeoPage"
       WHERE "live" = true AND "noindex" = false AND "issues" @> '[{"rule":"expired_indexed"}]'::jsonb
       ORDER BY "gscImpressions" DESC, "views7d" DESC LIMIT $1`,
      limit
    ),
    prisma.seoPage.findMany({
      where: { live: true, views7d: { gt: 0 }, contentAt: { lt: new Date(Date.now() - 30 * DAY) } },
      orderBy: { views7d: "desc" },
      take: limit,
      select: { id: true, entityType: true, entityId: true, path: true, title: true, views7d: true, gscImpressions: true, contentAt: true },
    }),
  ])
  // Expired jobs: suggest the job's result / admit card page as the redirect target.
  const jobIds = expired.filter((e) => e.entityType === "JOB").map((e) => e.entityId)
  const [results, admits] = jobIds.length
    ? await Promise.all([
        prisma.result.findMany({ where: { jobId: { in: jobIds }, moderation: "APPROVED" }, select: { jobId: true, slug: true }, orderBy: { createdAt: "desc" } }),
        prisma.admitCard.findMany({ where: { jobId: { in: jobIds }, moderation: "APPROVED" }, select: { jobId: true, slug: true }, orderBy: { createdAt: "desc" } }),
      ])
    : [[], []]
  const target = (jobId: string) => {
    const r = results.find((x) => x.jobId === jobId)
    if (r) return seoPath("RESULT", r.slug)
    const a = admits.find((x) => x.jobId === jobId)
    return a ? seoPath("ADMIT_CARD", a.slug) : null
  }
  return {
    expired: expired.map((e) => ({ ...e, suggestedRedirect: e.entityType === "JOB" ? target(e.entityId) : null })),
    stale,
  }
}

const TOUCHABLE = new Set<SeoEntityType>(["JOB", "PRIVATE_JOB", "BLOG"])

/**
 * Refresh: bump updatedAt where the model has one (sitemap lastmod), revalidate the
 * page and its lists, and ping IndexNow once for the whole batch.
 */
export async function refreshPages(items: { entityType: SeoEntityType; entityId: string }[]) {
  const paths: string[] = []
  for (const it of items.slice(0, 200)) {
    const model = prisma[MODEL[it.entityType]] as unknown as {
      findUnique: (a: unknown) => Promise<{ slug: string } | null>
      update: (a: unknown) => Promise<unknown>
    }
    const row = await model.findUnique({ where: { id: it.entityId }, select: { slug: true } })
    if (!row) continue
    if (TOUCHABLE.has(it.entityType)) await model.update({ where: { id: it.entityId }, data: { updatedAt: new Date() } })
    revalidatePublicContent(SEO_CONTENT_KIND[it.entityType], row.slug)
    paths.push(seoPath(it.entityType, row.slug))
  }
  const ping = await pingIndexNow(paths).catch((e) => ({ ok: false, submitted: 0, skipped: e instanceof Error ? e.message : "ping failed" }))
  if (ping.ok && paths.length) await prisma.seoPage.updateMany({ where: { path: { in: paths } }, data: { lastPingedAt: new Date() } })
  return { refreshed: paths.length, ping }
}

// ─── Redirects & 404s ─────────────────────────────────────────────────────────

export function normalizePath(p: string): string {
  const t = p.trim()
  let path = t
  try {
    if (/^https?:\/\//i.test(t)) path = new URL(t).pathname
  } catch {
    // keep as typed
  }
  path = `/${path.replace(/^\/+/, "")}`.replace(/\/+$/, "")
  return path || "/"
}

/** Unresolved 404s with the closest live page by URL similarity (one query). */
export async function notFoundSuggestions(limit = 50) {
  return prisma.$queryRawUnsafe<{ id: string; fromPath: string; hits: number; lastHitAt: Date | null; suggestion: string | null; sim: number | null }[]>(
    `SELECT r."id", r."fromPath", r."hits", r."lastHitAt", s."path" AS suggestion, s.sim
     FROM (SELECT * FROM "SeoRedirect" WHERE "active" = false ORDER BY "hits" DESC LIMIT $1) r
     LEFT JOIN LATERAL (
       SELECT "path", similarity("path", r."fromPath")::float8 AS sim FROM "SeoPage"
       WHERE "live" = true AND "noindex" = false AND split_part("path", '/', 2) = split_part(r."fromPath", '/', 2)
       ORDER BY similarity("path", r."fromPath") DESC LIMIT 1
     ) s ON true
     ORDER BY r."hits" DESC`,
    limit
  )
}
