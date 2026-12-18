import { describe, expect, it } from "vitest"
import { bucketize, timelineFor } from "@/lib/analytics/buckets"

const NOW = new Date("2026-12-18T15:00:00Z")

describe("timelineFor", () => {
  it("covers the last N whole UTC days including today", () => {
    const t = timelineFor(7, NOW)
    expect(t.current.since.toISOString()).toBe("2026-12-12T00:00:00.000Z")
    expect(t.current.until.toISOString()).toBe("2026-12-19T00:00:00.000Z")
    expect(t.previous.since.toISOString()).toBe("2026-12-05T00:00:00.000Z")
    expect(t.labels).toHaveLength(7)
  })
})

describe("bucketize", () => {
  it("places days in their bucket and ignores days outside the period", () => {
    const t = timelineFor(7, NOW)
    const counts = new Map([
      ["2026-12-12", 2],
      ["2026-12-18", 5],
      ["2026-12-11", 99],
    ])
    expect(bucketize(counts, t.current, t)).toEqual([2, 0, 0, 0, 0, 0, 5])
  })

  it("groups several days per bucket on long ranges", () => {
    const t = timelineFor(90, NOW)
    const counts = new Map([
      ["2026-12-18", 1],
      ["2026-12-17", 1],
      ["2026-12-16", 1],
      ["2026-12-15", 1],
    ])
    const buckets = bucketize(counts, t.current, t)
    expect(buckets.at(-1)).toBe(3)
    expect(buckets.at(-2)).toBe(1)
  })
})
