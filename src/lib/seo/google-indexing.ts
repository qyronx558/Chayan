import { prisma } from "@/lib/prisma"
import { isJobOpen } from "@/lib/jobs/open"
import { INDEXABLE_PRIVATE_JOB_WHERE } from "@/lib/private-jobs/indexing"
import { loadSeoCredentials } from "./credentials"
import { accessToken, gscConfigured } from "./gsc"
import { siteBase } from "./indexnow"
import { noindexPaths } from "./public"
import { seoPath } from "./types"

/**
 * Google Indexing API: asks Google to crawl a job page within minutes. Google accepts it only for
 * pages with JobPosting data, so other posts rely on the sitemap. Uses the Search Console service
 * account, which must be an Owner of the property, with the Indexing API switched on in its project.
 */

const ENDPOINT = "https://indexing.googleapis.com/v3/urlNotifications:publish"
const SCOPE = "https://www.googleapis.com/auth/indexing"
const DAILY_QUOTA = 200
/** Small enough to finish after one response; what is left goes out with the next publish. */
const MAX_PER_RUN = 50
const PARALLEL_REQUESTS = 5
const DAY_MS = 86_400_000

type NoticeType = "URL_UPDATED" | "URL_DELETED"

export interface Notice {
  path: string
  type: NoticeType
}

interface JobPage {
  path: string
  isOpen: boolean
  /** Null when edits are not worth a second request. */
  editedAt: Date | null
}

/** Removed pages first, then changed ones, then pages Google has never been told about. */
export function planNotices(pages: JobPage[], sentAtByPath: Map<string, Date>): Notice[] {
  const livePaths = new Set(pages.map((page) => page.path))
  const removed = [...sentAtByPath.keys()].filter((path) => !livePaths.has(path))
  const changed = pages.filter(({ path, editedAt }) => {
    const sentAt = sentAtByPath.get(path)
    return sentAt !== undefined && editedAt !== null && editedAt > sentAt
  })
  const unknown = pages.filter(({ path, isOpen }) => isOpen && !sentAtByPath.has(path))
  return [
    ...removed.map((path): Notice => ({ path, type: "URL_DELETED" })),
    ...[...changed, ...unknown].map(({ path }): Notice => ({ path, type: "URL_UPDATED" })),
  ]
}

export async function notifyGoogleOfJobs(fetchFn: typeof fetch = fetch): Promise<{ sent: number; waiting: number; skipped?: string }> {
  await loadSeoCredentials()
  if (!gscConfigured()) return { sent: 0, waiting: 0, skipped: "Search Console is not connected" }

  const [pages, notices] = await Promise.all([loadJobPages(), prisma.googleIndexNotice.findMany()])
  const planned = planNotices(pages, new Map(notices.map((notice) => [notice.path, notice.sentAt])))
  const sentToday = notices.filter((notice) => Date.now() - notice.sentAt.getTime() < DAY_MS).length
  const batch = planned.slice(0, Math.min(MAX_PER_RUN, Math.max(0, DAILY_QUOTA - sentToday)))
  if (!batch.length) return { sent: 0, waiting: planned.length }

  const token = await accessToken(fetchFn, SCOPE)
  let sent = 0
  for (let i = 0; i < batch.length; i += PARALLEL_REQUESTS) {
    const group = batch.slice(i, i + PARALLEL_REQUESTS)
    await Promise.all(group.map((notice) => sendNotice(notice, token, fetchFn)))
    sent += group.length
  }
  return { sent, waiting: planned.length - sent }
}

async function loadJobPages(): Promise<JobPage[]> {
  const [jobs, privateJobs, hiddenPaths] = await Promise.all([
    prisma.job.findMany({
      where: { moderation: "APPROVED" },
      select: { slug: true, status: true, lastDate: true, updatedAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.privateJob.findMany({ where: INDEXABLE_PRIVATE_JOB_WHERE, select: { slug: true }, orderBy: { createdAt: "desc" } }),
    noindexPaths(),
  ])
  const pages: JobPage[] = [
    ...jobs.map((job) => ({ path: seoPath("JOB", job.slug), isOpen: isJobOpen(job), editedAt: job.updatedAt })),
    // Feed syncs touch every private job several times a day, which would use up the quota.
    ...privateJobs.map((job) => ({ path: seoPath("PRIVATE_JOB", job.slug), isOpen: true, editedAt: null })),
  ]
  return pages.filter((page) => !hiddenPaths.has(page.path))
}

async function sendNotice({ path, type }: Notice, token: string, fetchFn: typeof fetch): Promise<void> {
  const res = await fetchFn(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ url: `${siteBase()}${path}`, type }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`Google refused ${type} for ${path}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
  if (type === "URL_DELETED") await prisma.googleIndexNotice.deleteMany({ where: { path } })
  else await prisma.googleIndexNotice.upsert({ where: { path }, create: { path }, update: { sentAt: new Date() } })
}
