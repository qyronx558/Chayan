import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { utcDate, utcTimestamp } from "@/lib/sql-time"
import { compareKeys, type BatchCounters, type CounterRow, type DayTotals, type TrackedEntityType, type VitalBucketRow } from "./ingest"

type Statement = Prisma.PrismaPromise<number>

interface CounterTable {
  table: "PageViewHourly" | "PageViewDaily"
  bucketColumn: "hour" | "date"
}

const HOURLY: CounterTable = { table: "PageViewHourly", bucketColumn: "hour" }
const DAILY: CounterTable = { table: "PageViewDaily", bucketColumn: "date" }

interface EntityViewTable {
  table: "JobView" | "PrivateJobView"
  foreignKey: "jobId" | "privateJobId"
  parent: "Job" | "PrivateJob"
}

const JOB_VIEWS: EntityViewTable = { table: "JobView", foreignKey: "jobId", parent: "Job" }
const PRIVATE_JOB_VIEWS: EntityViewTable = { table: "PrivateJobView", foreignKey: "privateJobId", parent: "PrivateJob" }

export async function saveBatchCounters(counters: BatchCounters): Promise<void> {
  const statements = [
    ...upsertPageViews(HOURLY, counters.hour, counters.rows),
    ...upsertPageViews(DAILY, counters.date, counters.rows),
    ...upsertVitals(counters.date, counters.vitalBuckets),
    ...bumpEntityCounters(counters.date, counters.entityViews),
    ...upsertDayTotals(counters.date, counters.totals),
  ]
  if (statements.length > 0) await prisma.$transaction(statements)
}

function upsertPageViews({ table, bucketColumn }: CounterTable, bucket: Date, rows: CounterRow[]): Statement[] {
  if (rows.length === 0) return []
  const bucketValue = bucketColumn === "date" ? utcDate(bucket) : utcTimestamp(bucket)
  return [
    prisma.$executeRaw`
      INSERT INTO ${Prisma.raw(`"${table}"`)} (${Prisma.raw(`"${bucketColumn}"`)}, "path", "source", "aiEngine", "entityType", "entityId", "views", "sessions")
      SELECT ${bucketValue}, * FROM unnest(
        ${rows.map((r) => r.path)}::text[], ${rows.map((r) => r.source)}::text[], ${rows.map((r) => r.aiEngine)}::text[],
        ${rows.map((r) => r.entityType)}::text[], ${rows.map((r) => r.entityId)}::text[],
        ${rows.map((r) => r.views)}::int[], ${rows.map((r) => r.sessions)}::int[]
      )
      ON CONFLICT (${Prisma.raw(`"${bucketColumn}"`)}, "path", "source", "aiEngine", "entityType", "entityId") DO UPDATE SET
        "views" = ${Prisma.raw(`"${table}"`)}."views" + EXCLUDED."views",
        "sessions" = ${Prisma.raw(`"${table}"`)}."sessions" + EXCLUDED."sessions"`,
  ]
}

function upsertVitals(date: Date, rows: VitalBucketRow[]): Statement[] {
  if (rows.length === 0) return []
  return [
    prisma.$executeRaw`
      INSERT INTO "WebVitalDaily" ("date", "template", "metric", "bucket", "samples")
      SELECT ${utcDate(date)}, * FROM unnest(
        ${rows.map((r) => r.template)}::text[], ${rows.map((r) => r.metric)}::text[],
        ${rows.map((r) => r.bucket)}::int[], ${rows.map((r) => r.samples)}::int[]
      )
      ON CONFLICT ("date", "template", "metric", "bucket") DO UPDATE SET
        "samples" = "WebVitalDaily"."samples" + EXCLUDED."samples"`,
  ]
}

function bumpEntityCounters(date: Date, entityViews: Map<TrackedEntityType, Map<string, number>>): Statement[] {
  const statements: Statement[] = []
  const jobs = sortedEntries(entityViews.get("JOB"))
  const privateJobs = sortedEntries(entityViews.get("PRIVATE_JOB"))
  const blogPosts = sortedEntries(entityViews.get("BLOG"))
  if (jobs.length > 0) statements.push(upsertDailyEntityViews(JOB_VIEWS, date, jobs))
  if (privateJobs.length > 0) {
    statements.push(addToViewsColumn("PrivateJob", privateJobs))
    statements.push(upsertDailyEntityViews(PRIVATE_JOB_VIEWS, date, privateJobs))
  }
  if (blogPosts.length > 0) statements.push(addToViewsColumn("BlogPost", blogPosts))
  return statements
}

function upsertDailyEntityViews({ table, foreignKey, parent }: EntityViewTable, date: Date, entries: Array<[string, number]>): Statement {
  const ids = entries.map(([id]) => id)
  const views = entries.map(([, count]) => count)
  return prisma.$executeRaw`
    INSERT INTO ${Prisma.raw(`"${table}"`)} ("id", ${Prisma.raw(`"${foreignKey}"`)}, "date", "views")
    SELECT gen_random_uuid()::text, v.id, ${utcTimestamp(date)}, v.views
    FROM unnest(${ids}::text[], ${views}::int[]) AS v(id, views)
    JOIN ${Prisma.raw(`"${parent}"`)} p ON p."id" = v.id
    ON CONFLICT (${Prisma.raw(`"${foreignKey}"`)}, "date") DO UPDATE SET
      "views" = ${Prisma.raw(`"${table}"`)}."views" + EXCLUDED."views"`
}

function addToViewsColumn(table: "PrivateJob" | "BlogPost", entries: Array<[string, number]>): Statement {
  const ids = entries.map(([id]) => id)
  const views = entries.map(([, count]) => count)
  return prisma.$executeRaw`
    UPDATE ${Prisma.raw(`"${table}"`)} t SET "views" = t."views" + v.views
    FROM unnest(${ids}::text[], ${views}::int[]) AS v(id, views)
    WHERE t."id" = v.id`
}

function upsertDayTotals(date: Date, totals: DayTotals): Statement[] {
  const hasAny = Object.values(totals).some((value) => value > 0)
  if (!hasAny) return []
  return [
    prisma.$executeRaw`
      INSERT INTO "AnalyticsDay" ("date", "views", "visitors", "botViews", "mobileViews", "tabletViews", "desktopViews", "timeOnPageSec", "timeOnPageCount")
      VALUES (${utcTimestamp(date)}, ${totals.views}, ${totals.visitors}, ${totals.botViews}, ${totals.mobileViews},
              ${totals.tabletViews}, ${totals.desktopViews}, ${totals.timeOnPageSec}, ${totals.timeOnPageCount})
      ON CONFLICT ("date") DO UPDATE SET
        "views" = "AnalyticsDay"."views" + EXCLUDED."views",
        "visitors" = "AnalyticsDay"."visitors" + EXCLUDED."visitors",
        "botViews" = "AnalyticsDay"."botViews" + EXCLUDED."botViews",
        "mobileViews" = "AnalyticsDay"."mobileViews" + EXCLUDED."mobileViews",
        "tabletViews" = "AnalyticsDay"."tabletViews" + EXCLUDED."tabletViews",
        "desktopViews" = "AnalyticsDay"."desktopViews" + EXCLUDED."desktopViews",
        "timeOnPageSec" = "AnalyticsDay"."timeOnPageSec" + EXCLUDED."timeOnPageSec",
        "timeOnPageCount" = "AnalyticsDay"."timeOnPageCount" + EXCLUDED."timeOnPageCount"`,
  ]
}

function sortedEntries(counts: Map<string, number> | undefined): Array<[string, number]> {
  return [...(counts ?? new Map<string, number>()).entries()].sort(([a], [b]) => compareKeys(a, b))
}
