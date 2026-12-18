import { afterAll, beforeEach, describe, expect, it } from "vitest"

/**
 * Page-view counters against a real, LOCAL Postgres with the migrations applied.
 * Skipped unless ANALYTICS_TEST_DATABASE_URL is set; refuses any non-local host.
 *   ANALYTICS_TEST_DATABASE_URL=postgresql://postgres:...@localhost:5432/govjobs npx vitest run tests/integration/analytics-local
 */
const DB = process.env.ANALYTICS_TEST_DATABASE_URL
const isLocal = !!DB && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(DB)

import { prisma } from "@/lib/prisma"
import { countBatch, parseTrackBatch } from "@/lib/analytics/ingest"
import { saveBatchCounters } from "@/lib/analytics/counter-store"

const NOW = new Date("2099-01-01T10:30:00Z")
const DAY = new Date("2099-01-01T00:00:00Z")
const PATHS = ["/test-counters/a", "/test-counters/b", "/test-counters/c"]

function batchFor(paths: string[], newSession = false) {
  const batch = parseTrackBatch({
    views: paths.map((path) => ({ path, newSession })),
    vitals: [{ path: paths[0], metrics: [{ metric: "LCP", value: 1500 }] }],
  })
  return countBatch(batch, { isHuman: true, device: "desktop", siteHost: "chayanjobs.in", now: NOW })
}

async function cleanUp() {
  await prisma.pageViewHourly.deleteMany({ where: { hour: { gte: DAY } } })
  await prisma.pageViewDaily.deleteMany({ where: { date: { gte: DAY } } })
  await prisma.webVitalDaily.deleteMany({ where: { date: { gte: DAY } } })
  await prisma.analyticsDay.deleteMany({ where: { date: { gte: DAY } } })
}

describe.skipIf(!isLocal)("page-view counters on Postgres", () => {
  beforeEach(cleanUp)
  afterAll(async () => {
    await cleanUp()
    await prisma.$disconnect()
  })

  it("adds up concurrent batches for the same pages exactly, without deadlocks", async () => {
    const batches = Array.from({ length: 20 }, (_, i) => batchFor(i % 2 ? PATHS : [...PATHS].reverse(), i < 5))
    await Promise.all(batches.map((counters) => saveBatchCounters(counters)))

    const daily = await prisma.pageViewDaily.findMany({ where: { date: DAY }, orderBy: { path: "asc" } })
    expect(daily.map((row) => [row.path, row.views, row.sessions])).toEqual(PATHS.map((path) => [path, 20, 5]))
    const hourly = await prisma.pageViewHourly.aggregate({ where: { hour: new Date("2099-01-01T10:00:00Z") }, _sum: { views: true } })
    expect(hourly._sum.views).toBe(60)
    const day = await prisma.analyticsDay.findUniqueOrThrow({ where: { date: DAY } })
    expect([day.views, day.visitors, day.desktopViews]).toEqual([60, 15, 60])
    const vitals = await prisma.webVitalDaily.aggregate({ where: { date: DAY }, _sum: { samples: true } })
    expect(vitals._sum.samples).toBe(20)
  })

  it("ignores entity ids that do not exist instead of failing the batch", async () => {
    const counters = countBatch(parseTrackBatch({ views: [{ path: "/apply/ghost", entityType: "JOB", entityId: "no-such-job" }] }), {
      isHuman: true,
      device: "mobile",
      siteHost: "chayanjobs.in",
      now: NOW,
    })
    await saveBatchCounters(counters)
    expect(await prisma.jobView.count({ where: { jobId: "no-such-job" } })).toBe(0)
    expect(await prisma.pageViewDaily.count({ where: { date: DAY, entityId: "no-such-job" } })).toBe(1)
  })
})
