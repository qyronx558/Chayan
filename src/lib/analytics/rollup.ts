import { prisma } from "@/lib/prisma"
import { daysBefore, startOfUtcDay } from "@/lib/dates"
import { percentileFromHistogram } from "./vitals-buckets"

export const HOURLY_RETENTION_DAYS = 8
export const DAILY_RETENTION_DAYS = 400
export const VITALS_RETENTION_DAYS = 90
export const LEGACY_EVENT_RETENTION_DAYS = 30

export interface RollupResult {
  day: string
  views: number
  signups: number
  jobsPublished: number
  latencyP95: number | null
  purged: Record<string, number>
}

export async function runAnalyticsRollup(now = new Date()): Promise<RollupResult> {
  const day = daysBefore(startOfUtcDay(now), 1)
  const finalized = await finalizeDay(day)
  const purged = await purgeOldAnalytics(now)
  return { day: day.toISOString().slice(0, 10), ...finalized, purged }
}

async function finalizeDay(day: Date) {
  const nextDay = daysBefore(day, -1)
  const createdThatDay = { createdAt: { gte: day, lt: nextDay } }
  const [signups, jobsPublished, lcp, totals] = await Promise.all([
    prisma.user.count({ where: createdThatDay }),
    prisma.job.count({ where: createdThatDay }),
    prisma.webVitalDaily.findMany({ where: { date: day, metric: "LCP" }, select: { bucket: true, samples: true } }),
    prisma.analyticsDay.findUnique({ where: { date: day }, select: { views: true, botViews: true, timeOnPageSec: true, timeOnPageCount: true } }),
  ])
  const views = totals?.views ?? 0
  const allViews = views + (totals?.botViews ?? 0)
  const latencyP95 = percentileFromHistogram("LCP", lcp, 0.95)
  const avgTimeOnPageMs = totals?.timeOnPageCount ? Math.round((Number(totals.timeOnPageSec) / totals.timeOnPageCount) * 1000) : null
  const derived = {
    signups,
    jobsPublished,
    latencyP95,
    avgTimeOnPageMs,
    humanShare: allViews > 0 ? views / allViews : 1,
    botShare: allViews > 0 ? 1 - views / allViews : 0,
  }
  await prisma.analyticsDay.upsert({ where: { date: day }, create: { date: day, ...derived }, update: derived })
  return { views, signups, jobsPublished, latencyP95 }
}

async function purgeOldAnalytics(now: Date): Promise<Record<string, number>> {
  const before = (days: number) => daysBefore(startOfUtcDay(now), days)
  const [hourly, daily, vitals, legacyViews, legacyVitals] = await prisma.$transaction([
    prisma.pageViewHourly.deleteMany({ where: { hour: { lt: before(HOURLY_RETENTION_DAYS) } } }),
    prisma.pageViewDaily.deleteMany({ where: { date: { lt: before(DAILY_RETENTION_DAYS) } } }),
    prisma.webVitalDaily.deleteMany({ where: { date: { lt: before(VITALS_RETENTION_DAYS) } } }),
    prisma.pageViewEvent.deleteMany({ where: { createdAt: { lt: before(LEGACY_EVENT_RETENTION_DAYS) } } }),
    prisma.webVitalEvent.deleteMany({ where: { createdAt: { lt: before(LEGACY_EVENT_RETENTION_DAYS) } } }),
  ])
  return { hourly: hourly.count, daily: daily.count, vitals: vitals.count, legacyViews: legacyViews.count, legacyVitals: legacyVitals.count }
}
