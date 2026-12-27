import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { logAndReturn } from "@/lib/log-fallback"

/**
 * Deletes job postings that expired long ago. A posting is kept while anything
 * still depends on it: linked results / admit cards / answer keys / syllabus,
 * a user's application tracker, a follower waiting for its result, comments, coin or reward records, an active
 * featured slide, or (feed jobs) the source still listing it.
 */

const DAY = 86_400_000
const BATCH = 200

export interface PurgeCounts {
  deleted: number
  kept: number
}

export interface PurgeResult {
  dryRun: boolean
  at: string
  jobs: PurgeCounts
  privateJobs: PurgeCounts
  capped: boolean
  slugs: { job: string[]; privateJob: string[] }
  samples: { job: string[]; privateJob: string[] }
}

export type StoredPurgeResult = Omit<PurgeResult, "slugs" | "samples" | "dryRun">

export interface RetentionSettings {
  enabled: boolean
  jobGraceDays: number
  privateJobGraceDays: number
  lastRunAt: Date | null
  lastResult: StoredPurgeResult | null
  saved: boolean
  updatedAt: Date | null
}

export const RETENTION_DEFAULTS = { enabled: true, jobGraceDays: 30, privateJobGraceDays: 30 }

export const retentionPatchSchema = z
  .object({
    enabled: z.boolean(),
    jobGraceDays: z.number().int().min(7).max(365),
    privateJobGraceDays: z.number().int().min(7).max(365),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update")

export async function getRetentionSettings(): Promise<RetentionSettings> {
  try {
    const row = await prisma.contentRetentionSettings.findUnique({ where: { id: "default" } })
    if (row) {
      return {
        enabled: row.enabled,
        jobGraceDays: row.jobGraceDays,
        privateJobGraceDays: row.privateJobGraceDays,
        lastRunAt: row.lastRunAt,
        lastResult: (row.lastResult as StoredPurgeResult | null) ?? null,
        saved: true,
        updatedAt: row.updatedAt,
      }
    }
  } catch {
    // table missing until the migration is applied: report defaults
  }
  return { ...RETENTION_DEFAULTS, lastRunAt: null, lastResult: null, saved: false, updatedAt: null }
}

export async function saveRetentionSettings(patch: z.infer<typeof retentionPatchSchema>, userId: string): Promise<RetentionSettings> {
  await prisma.contentRetentionSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...RETENTION_DEFAULTS, ...patch, updatedById: userId },
    update: { ...patch, updatedById: userId },
  })
  return getRetentionSettings()
}

export function jobPurgeWhere(cutoff: Date): Prisma.JobWhereInput {
  return {
    status: "EXPIRED",
    OR: [{ lastDate: { lt: cutoff } }, { lastDate: null, updatedAt: { lt: cutoff } }],
    result: { none: {} },
    admitCard: { none: {} },
    answerKey: { none: {} },
    syllabus: { none: {} },
  }
}

export function privateJobPurgeWhere(cutoff: Date): Prisma.PrivateJobWhereInput {
  return {
    status: "EXPIRED",
    AND: [
      { OR: [{ closedAt: { lt: cutoff } }, { closedAt: null, updatedAt: { lt: cutoff } }] },
      { OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: cutoff } }] },
    ],
    applications: { none: {} },
  }
}

async function featuredLinks(): Promise<string[]> {
  const rows = await prisma.featuredItem.findMany({ where: { isActive: true }, select: { linkUrl: true, ctaUrl: true } })
  return rows.flatMap((r) => [r.linkUrl, r.ctaUrl ?? ""]).filter(Boolean)
}

function linkedFromFeatured(links: string[], prefix: string, slug: string): boolean {
  const needle = `${prefix}/${slug}`
  return links.some((l) => l.includes(needle))
}

async function protectedJobIds(ids: string[]): Promise<Set<string>> {
  const [apps, follows, threads] = await Promise.all([
    prisma.application.findMany({ where: { jobId: { in: ids } }, select: { jobId: true } }),
    prisma.pushFollow.findMany({ where: { jobId: { in: ids } }, select: { jobId: true } }),
    prisma.discussionThread.findMany({ where: { postType: "JOB", postId: { in: ids }, commentCount: { gt: 0 } }, select: { postId: true } }),
  ])
  return new Set([...apps.map((a) => a.jobId), ...follows.map((f) => f.jobId as string), ...threads.map((t) => t.postId)])
}

async function protectedPrivateJobIds(ids: string[]): Promise<Set<string>> {
  const [coins, rewards, threads] = await Promise.all([
    prisma.coinLedger.findMany({ where: { jobId: { in: ids } }, select: { jobId: true } }),
    prisma.rewardEnrollment.findMany({ where: { rewardedJobId: { in: ids } }, select: { rewardedJobId: true } }),
    prisma.discussionThread.findMany({ where: { postType: "PRIVATE_JOB", postId: { in: ids }, commentCount: { gt: 0 } }, select: { postId: true } }),
  ])
  return new Set([
    ...coins.map((c) => c.jobId as string),
    ...rewards.map((r) => r.rewardedJobId as string),
    ...threads.map((t) => t.postId),
  ])
}

interface Candidate {
  id: string
  slug: string
  title: string
}

async function sweep(opts: {
  max: number
  dryRun: boolean
  links: string[]
  prefixes: string[]
  page: (afterId: string | undefined) => Promise<Candidate[]>
  guard: (ids: string[]) => Promise<Set<string>>
  remove: (ids: string[]) => Promise<number>
}) {
  const out = { deleted: 0, kept: 0, slugs: [] as string[], samples: [] as string[], capped: false }
  let afterId: string | undefined
  for (;;) {
    const rows = await opts.page(afterId)
    if (!rows.length) break
    afterId = rows[rows.length - 1].id
    const blocked = await opts.guard(rows.map((r) => r.id))
    const doomed = rows.filter((r) => !blocked.has(r.id) && !opts.prefixes.some((p) => linkedFromFeatured(opts.links, p, r.slug)))
    out.kept += rows.length - doomed.length
    const room = opts.max - out.deleted
    const take = doomed.slice(0, room)
    if (take.length) {
      const n = opts.dryRun ? take.length : await opts.remove(take.map((r) => r.id))
      out.deleted += n
      out.slugs.push(...take.map((r) => r.slug))
      if (out.samples.length < 8) out.samples.push(...take.slice(0, 8 - out.samples.length).map((r) => r.title))
    }
    if (doomed.length > room) {
      out.capped = true
      break
    }
    if (rows.length < BATCH) break
  }
  return out
}

export async function purgeExpiredContent(opts: {
  jobGraceDays: number
  privateJobGraceDays: number
  dryRun?: boolean
  maxPerKind?: number
  now?: Date
}): Promise<PurgeResult> {
  const now = opts.now ?? new Date()
  const dryRun = opts.dryRun ?? false
  const max = opts.maxPerKind ?? 2000
  const jobCutoff = new Date(now.getTime() - opts.jobGraceDays * DAY)
  const privateCutoff = new Date(now.getTime() - opts.privateJobGraceDays * DAY)
  const links = await featuredLinks()

  const jobs = await sweep({
    max,
    dryRun,
    links,
    prefixes: ["/apply", "/jobs"],
    page: (afterId) =>
      prisma.job.findMany({
        where: { ...jobPurgeWhere(jobCutoff), ...(afterId ? { id: { gt: afterId } } : {}) },
        orderBy: { id: "asc" },
        take: BATCH,
        select: { id: true, slug: true, title: true },
      }),
    guard: protectedJobIds,
    remove: async (ids) => {
      const [, , removed] = await prisma.$transaction([
        prisma.bookmark.deleteMany({ where: { jobId: { in: ids } } }),
        prisma.jobView.deleteMany({ where: { jobId: { in: ids } } }),
        prisma.job.deleteMany({ where: { id: { in: ids }, ...jobPurgeWhere(jobCutoff) } }),
      ])
      return removed.count
    },
  })

  const privateJobs = await sweep({
    max,
    dryRun,
    links,
    prefixes: ["/private-jobs"],
    page: (afterId) =>
      prisma.privateJob.findMany({
        where: { ...privateJobPurgeWhere(privateCutoff), ...(afterId ? { id: { gt: afterId } } : {}) },
        orderBy: { id: "asc" },
        take: BATCH,
        select: { id: true, slug: true, title: true },
      }),
    guard: protectedPrivateJobIds,
    remove: async (ids) => {
      const [, removed] = await prisma.$transaction([
        prisma.bookmark.deleteMany({ where: { privateJobId: { in: ids } } }),
        prisma.privateJob.deleteMany({ where: { id: { in: ids }, ...privateJobPurgeWhere(privateCutoff) } }),
      ])
      return removed.count
    },
  })

  const result: PurgeResult = {
    dryRun,
    at: now.toISOString(),
    jobs: { deleted: jobs.deleted, kept: jobs.kept },
    privateJobs: { deleted: privateJobs.deleted, kept: privateJobs.kept },
    capped: jobs.capped || privateJobs.capped,
    slugs: { job: jobs.slugs, privateJob: privateJobs.slugs },
    samples: { job: jobs.samples, privateJob: privateJobs.samples },
  }

  if (!dryRun) {
    const stored: StoredPurgeResult = { at: result.at, jobs: result.jobs, privateJobs: result.privateJobs, capped: result.capped }
    await prisma.contentRetentionSettings
      .upsert({
        where: { id: "default" },
        create: { id: "default", ...RETENTION_DEFAULTS, lastRunAt: now, lastResult: stored as unknown as Prisma.InputJsonValue },
        update: { lastRunAt: now, lastResult: stored as unknown as Prisma.InputJsonValue },
      })
      .catch(logAndReturn("retention", null))
  }
  return result
}

/** Live / expired totals shown next to the cleanup controls. */
export async function contentTotals() {
  const [jobActive, jobExpired, privateActive, privateExpired] = await Promise.all([
    prisma.job.count({ where: { status: { not: "EXPIRED" } } }),
    prisma.job.count({ where: { status: "EXPIRED" } }),
    prisma.privateJob.count({ where: { status: { not: "EXPIRED" } } }),
    prisma.privateJob.count({ where: { status: "EXPIRED" } }),
  ])
  return { job: { live: jobActive, expired: jobExpired }, privateJob: { live: privateActive, expired: privateExpired } }
}
