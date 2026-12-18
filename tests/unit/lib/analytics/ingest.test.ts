import { describe, expect, it } from "vitest"
import { countBatch, MAX_VIEWS_PER_BATCH, parseTrackBatch, type BatchContext } from "@/lib/analytics/ingest"

const NOW = new Date("2026-12-18T10:42:13Z")
const human: BatchContext = { isHuman: true, device: "mobile", siteHost: "chayanjobs.in", now: NOW }

function view(overrides: Record<string, unknown> = {}) {
  return { path: "/jobs", ...overrides }
}

describe("parseTrackBatch", () => {
  it("returns nothing for empty or malformed bodies", () => {
    expect(parseTrackBatch(null)).toEqual({ views: [], vitals: [] })
    expect(parseTrackBatch("nope")).toEqual({ views: [], vitals: [] })
    expect(parseTrackBatch({ views: [] })).toEqual({ views: [], vitals: [] })
  })

  it("accepts the legacy single-view body", () => {
    expect(parseTrackBatch({ path: "/results" }).views).toHaveLength(1)
  })

  it("caps a batch at the view limit", () => {
    const views = Array.from({ length: MAX_VIEWS_PER_BATCH + 5 }, () => view())
    expect(parseTrackBatch({ views }).views).toHaveLength(MAX_VIEWS_PER_BATCH)
  })

  it("drops unsafe paths and strips query strings and trailing slashes", () => {
    const { views } = parseTrackBatch({ views: [view({ path: "https://evil.test" }), view({ path: "/jobs/?q=1" }), view({ path: "/<script>" })] })
    expect(views.map((v) => v.path)).toEqual(["/jobs"])
  })

  it("keeps only known entity types with safe ids", () => {
    const { views } = parseTrackBatch({
      views: [
        view({ entityType: "JOB", entityId: "abc_123" }),
        view({ entityType: "USER", entityId: "abc" }),
        view({ entityType: "JOB", entityId: "x'; drop table" }),
      ],
    })
    expect(views.map((v) => [v.entityType, v.entityId])).toEqual([["JOB", "abc_123"], [null, null], [null, null]])
  })

  it("keeps only known, finite metrics", () => {
    const { vitals } = parseTrackBatch({
      vitals: [{ path: "/", metrics: [{ metric: "LCP", value: 1200 }, { metric: "FID", value: 3 }, { metric: "CLS", value: Infinity }, { metric: "time-on-page", value: 40 }] }],
    })
    expect(vitals.map((v) => v.metric)).toEqual(["LCP", "time-on-page"])
  })
})

describe("countBatch", () => {
  it("counts nothing but bot views for bots", () => {
    const counters = countBatch(parseTrackBatch({ views: [view(), view()] }), { ...human, isHuman: false })
    expect(counters.rows).toEqual([])
    expect(counters.totals.botViews).toBe(2)
    expect(counters.totals.views).toBe(0)
  })

  it("merges repeated views of the same page into one row", () => {
    const counters = countBatch(parseTrackBatch({ views: [view({ newSession: true }), view(), view({ path: "/results" })] }), human)
    expect(counters.rows).toEqual([
      expect.objectContaining({ path: "/jobs", views: 2, sessions: 1, source: "direct" }),
      expect.objectContaining({ path: "/results", views: 1, sessions: 0 }),
    ])
    expect(counters.totals).toMatchObject({ views: 3, visitors: 1, mobileViews: 3, desktopViews: 0 })
  })

  it("classifies the visit source and AI engine", () => {
    const counters = countBatch(
      parseTrackBatch({
        views: [view({ referrer: "https://chatgpt.com/" }), view({ path: "/a", referrer: "https://chayanjobs.in/jobs" }), view({ path: "/b", utmSource: "whatsapp" })],
      }),
      human
    )
    expect(counters.rows.map((r) => [r.path, r.source, r.aiEngine])).toEqual([
      ["/a", "internal", ""],
      ["/b", "social", ""],
      ["/jobs", "ai", "ChatGPT"],
    ])
  })

  it("sums entity views per id", () => {
    const counters = countBatch(
      parseTrackBatch({ views: [view({ entityType: "JOB", entityId: "j1" }), view({ entityType: "JOB", entityId: "j1" }), view({ entityType: "BLOG", entityId: "b1" })] }),
      human
    )
    expect(counters.entityViews.get("JOB")?.get("j1")).toBe(2)
    expect(counters.entityViews.get("BLOG")?.get("b1")).toBe(1)
  })

  it("buckets vitals by page template and adds time on page to the day totals", () => {
    const counters = countBatch(
      parseTrackBatch({
        vitals: [
          { path: "/apply/x", metrics: [{ metric: "LCP", value: 1100 }, { metric: "time-on-page", value: 5000 }] },
          { path: "/apply/y", metrics: [{ metric: "LCP", value: 1150 }, { metric: "time-on-page", value: 20 }] },
        ],
      }),
      human
    )
    expect(counters.vitalBuckets).toEqual([{ template: "/apply", metric: "LCP", bucket: 9, samples: 2 }])
    expect(counters.totals).toMatchObject({ timeOnPageSec: 3620, timeOnPageCount: 2 })
  })

  it("truncates the counter buckets to the UTC hour and day", () => {
    const counters = countBatch(parseTrackBatch({ views: [view()] }), human)
    expect(counters.hour.toISOString()).toBe("2026-12-18T10:00:00.000Z")
    expect(counters.date.toISOString()).toBe("2026-12-18T00:00:00.000Z")
  })

  it("orders rows by key so concurrent batches lock rows in the same order", () => {
    const counters = countBatch(parseTrackBatch({ views: [view({ path: "/z" }), view({ path: "/a" }), view({ path: "/m" })] }), human)
    expect(counters.rows.map((r) => r.path)).toEqual(["/a", "/m", "/z"])
  })
})
