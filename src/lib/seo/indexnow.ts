import { prisma } from "@/lib/prisma"
import { getSeoSettings, recordSeoState } from "./settings"
import { seoPath, type SeoEntityType } from "./types"
import { INDEXABLE_PRIVATE_JOB_WHERE } from "@/lib/private-jobs/indexing"

/**
 * IndexNow: tells Bing, Yandex, Seznam, Naver (and ChatGPT search, which reads
 * Bing's index) that URLs changed, so they recrawl within minutes. One POST per
 * up to 10,000 URLs. The key file is served at /indexnow-key.txt.
 */

const ENDPOINT = "https://api.indexnow.org/indexnow"
const MAX_URLS = 10_000
/** Feeds add thousands of private jobs a day, and every announced page brings bots. The sitemap lists the rest. */
const MAX_PRIVATE_JOBS = 200

export function siteBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "")
}

export interface PingResult {
  ok: boolean
  submitted: number
  status?: number
  skipped?: string
}

export async function pingIndexNow(paths: string[], fetchFn: typeof fetch = fetch): Promise<PingResult> {
  const settings = await getSeoSettings()
  if (!settings.indexNowEnabled || !settings.indexNowKey) return { ok: false, submitted: 0, skipped: "IndexNow is off" }
  const base = siteBase()
  if (/localhost|127\.0\.0\.1/.test(base)) return { ok: false, submitted: 0, skipped: "Not pinging from a local site URL" }
  const host = new URL(base).host
  const urlList = [...new Set(paths.filter((p) => p.startsWith("/")).map((p) => `${base}${p}`))].slice(0, MAX_URLS)
  if (!urlList.length) return { ok: true, submitted: 0, skipped: "Nothing changed" }
  const res = await fetchFn(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: settings.indexNowKey, keyLocation: `${base}/indexnow-key.txt`, urlList }),
    signal: AbortSignal.timeout(20_000),
  })
  // 200 = accepted, 202 = accepted, key validation pending.
  return { ok: res.status === 200 || res.status === 202, submitted: urlList.length, status: res.status }
}

/** Paths of public pages created or changed since `since` (one small select per type). */
export async function changedPathsSince(since: Date, limit = 5000): Promise<string[]> {
  const gt = { gt: since }
  const pick = <T extends { slug: string }>(type: SeoEntityType, rows: T[]) => rows.map((r) => seoPath(type, r.slug))
  const [jobs, priv, results, admits, keys, admissions, syllabi, blogs] = await Promise.all([
    prisma.job.findMany({ where: { moderation: "APPROVED", updatedAt: gt }, select: { slug: true }, take: limit }),
    prisma.privateJob.findMany({ where: { ...INDEXABLE_PRIVATE_JOB_WHERE, OR: [{ createdAt: gt }, { reviewedAt: gt }] }, select: { slug: true }, orderBy: { createdAt: "desc" }, take: MAX_PRIVATE_JOBS }),
    prisma.result.findMany({ where: { moderation: "APPROVED", OR: [{ createdAt: gt }, { reviewedAt: gt }] }, select: { slug: true }, take: limit }),
    prisma.admitCard.findMany({ where: { moderation: "APPROVED", OR: [{ createdAt: gt }, { reviewedAt: gt }] }, select: { slug: true }, take: limit }),
    prisma.answerKey.findMany({ where: { moderation: "APPROVED", OR: [{ createdAt: gt }, { reviewedAt: gt }] }, select: { slug: true }, take: limit }),
    prisma.admission.findMany({ where: { moderation: "APPROVED", OR: [{ createdAt: gt }, { reviewedAt: gt }] }, select: { slug: true }, take: limit }),
    prisma.syllabus.findMany({ where: { moderation: "APPROVED", OR: [{ createdAt: gt }, { reviewedAt: gt }] }, select: { slug: true }, take: limit }),
    prisma.blogPost.findMany({ where: { published: true, updatedAt: gt }, select: { slug: true }, take: limit }),
  ])
  return [
    ...pick("JOB", jobs),
    ...pick("PRIVATE_JOB", priv),
    ...pick("RESULT", results),
    ...pick("ADMIT_CARD", admits),
    ...pick("ANSWER_KEY", keys),
    ...pick("ADMISSION", admissions),
    ...pick("SYLLABUS", syllabi),
    ...pick("BLOG", blogs),
  ]
}

/** Scheduled flush: everything that changed since the last ping, in one IndexNow request. */
export async function flushIndexNow(): Promise<PingResult & { since: string }> {
  const settings = await getSeoSettings()
  const since = settings.lastPingAt ?? new Date(Date.now() - 24 * 3600_000)
  const startedAt = new Date()
  if (!settings.indexNowEnabled) return { ok: false, submitted: 0, skipped: "IndexNow is off", since: since.toISOString() }
  const paths = await changedPathsSince(since)
  const res = await pingIndexNow(paths)
  if (res.ok) {
    await recordSeoState({ lastPingAt: startedAt })
    if (paths.length) await prisma.seoPage.updateMany({ where: { path: { in: paths.slice(0, 2000) } }, data: { lastPingedAt: startedAt } })
  }
  return { ...res, since: since.toISOString() }
}
