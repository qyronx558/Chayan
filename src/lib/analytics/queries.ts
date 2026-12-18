import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { toUtcDayKey } from "@/lib/dates"
import { utcDate, utcTimestamp } from "@/lib/sql-time"

export type DayCounts = Map<string, number>

export type CreatedTable =
  | "Job"
  | "User"
  | "Result"
  | "Bookmark"
  | "AdmitCard"
  | "AnswerKey"
  | "Admission"
  | "Syllabus"
  | "BlogPost"
  | "PrivateJob"

export interface Period {
  since: Date
  until: Date
}

export async function createdPerDay(table: CreatedTable, period: Period, ownerId?: string): Promise<DayCounts> {
  const owner = ownerId ? Prisma.sql`AND "createdById" = ${ownerId}` : Prisma.empty
  const rows = await prisma.$queryRaw<Array<{ day: Date; n: number }>>`
    SELECT date_trunc('day', "createdAt") AS day, count(*)::int AS n
    FROM ${Prisma.raw(`"${table}"`)}
    WHERE "createdAt" >= ${utcTimestamp(period.since)} AND "createdAt" < ${utcTimestamp(period.until)} ${owner}
    GROUP BY 1`
  return new Map(rows.map((row) => [toUtcDayKey(row.day), row.n]))
}

export type AnalyticsDayRow = Awaited<ReturnType<typeof analyticsDays>>[number]

export function analyticsDays(period: Period) {
  return prisma.analyticsDay.findMany({
    where: { date: { gte: period.since, lt: period.until } },
    select: {
      date: true,
      views: true,
      visitors: true,
      botViews: true,
      mobileViews: true,
      tabletViews: true,
      desktopViews: true,
      timeOnPageSec: true,
      timeOnPageCount: true,
    },
  })
}

export async function viewsByEntityType(period: Period): Promise<Map<string, number>> {
  const rows = await prisma.pageViewDaily.groupBy({
    by: ["entityType"],
    where: { date: { gte: period.since, lt: period.until }, entityType: { not: "" } },
    _sum: { views: true },
  })
  return new Map(rows.map((row) => [row.entityType, row._sum.views ?? 0]))
}

export async function jobViewsByCategory(period: Period): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<Array<{ categoryId: string; views: number }>>`
    SELECT j."categoryId", sum(v."views")::int AS views
    FROM "JobView" v JOIN "Job" j ON j."id" = v."jobId"
    WHERE v."date" >= ${utcTimestamp(period.since)} AND v."date" < ${utcTimestamp(period.until)}
    GROUP BY 1`
  return new Map(rows.map((row) => [row.categoryId, row.views]))
}

export async function mostViewedJobs(period: Period, limit: number, ownerId?: string) {
  const owner = ownerId ? Prisma.sql`AND j."createdById" = ${ownerId}` : Prisma.sql`AND j."status" = 'ACTIVE'`
  return prisma.$queryRaw<Array<{ id: string; title: string; slug: string; department: string | null; views: number }>>`
    SELECT j."id", j."title", j."slug", d."name" AS department, coalesce(sum(v."views"), 0)::int AS views
    FROM "Job" j
    LEFT JOIN "Department" d ON d."id" = j."departmentId"
    LEFT JOIN "JobView" v ON v."jobId" = j."id" AND v."date" >= ${utcTimestamp(period.since)} AND v."date" < ${utcTimestamp(period.until)}
    WHERE TRUE ${owner}
    GROUP BY j."id", d."name"
    ORDER BY views DESC, j."createdAt" DESC
    LIMIT ${limit}`
}

export async function topLandingPages(period: Period, limit: number) {
  return prisma.$queryRaw<Array<{ path: string; views: number; visitors: number }>>`
    SELECT "path", sum("views")::int AS views, sum("sessions")::int AS visitors
    FROM "PageViewDaily"
    WHERE "date" >= ${utcDate(period.since)} AND "date" < ${utcDate(period.until)}
    GROUP BY 1
    ORDER BY visitors DESC, views DESC
    LIMIT ${limit}`
}

export async function visitorsBySource(period: Period): Promise<Map<string, number>> {
  const rows = await prisma.pageViewDaily.groupBy({
    by: ["source"],
    where: { date: { gte: period.since, lt: period.until } },
    _sum: { sessions: true },
  })
  return new Map(rows.map((row) => [row.source, row._sum.sessions ?? 0]))
}

export async function weeklyHeatmapIst(until: Date) {
  return prisma.$queryRaw<Array<{ dow: number; hour: number; views: number }>>`
    SELECT extract(dow FROM local)::int AS dow, extract(hour FROM local)::int AS hour, sum("views")::int AS views
    FROM (
      SELECT ("hour" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata' AS local, "views"
      FROM "PageViewHourly"
      WHERE "hour" >= ${utcTimestamp(new Date(until.getTime() - 7 * 86_400_000))} AND "hour" < ${utcTimestamp(until)}
    ) h
    GROUP BY 1, 2`
}

export async function topSearchTerms(period: Period, limit: number) {
  return prisma.$queryRaw<Array<{ term: string; count: number; results: number }>>`
    SELECT lower(trim("term")) AS term, count(*)::int AS count, max("resultCount")::int AS results
    FROM "SearchQuery"
    WHERE "createdAt" >= ${utcTimestamp(period.since)} AND "createdAt" < ${utcTimestamp(period.until)} AND trim("term") <> ''
    GROUP BY 1
    ORDER BY count DESC
    LIMIT ${limit}`
}

export async function lcpHistogram(period: Period) {
  const rows = await prisma.webVitalDaily.groupBy({
    by: ["date", "bucket"],
    where: { date: { gte: period.since, lt: period.until }, metric: "LCP" },
    _sum: { samples: true },
  })
  return rows.map((row) => ({ day: toUtcDayKey(row.date), bucket: row.bucket, samples: row._sum.samples ?? 0 }))
}

export async function errorLogsPerDay(period: Period): Promise<DayCounts> {
  const rows = await prisma.$queryRaw<Array<{ day: Date; n: number }>>`
    SELECT date_trunc('day', "createdAt") AS day, count(*)::int AS n
    FROM "Log"
    WHERE "action" LIKE '%ERROR%' AND "createdAt" >= ${utcTimestamp(period.since)} AND "createdAt" < ${utcTimestamp(period.until)}
    GROUP BY 1`
  return new Map(rows.map((row) => [toUtcDayKey(row.day), row.n]))
}
