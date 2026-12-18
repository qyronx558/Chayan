import { describe, expect, it } from "vitest"
import { bucketFor, percentileFromHistogram, templateOf } from "@/lib/analytics/vitals-buckets"

describe("bucketFor", () => {
  it("matches Postgres width_bucket on the bounds", () => {
    expect(bucketFor("LCP", 0)).toBe(1)
    expect(bucketFor("LCP", 99)).toBe(1)
    expect(bucketFor("LCP", 100)).toBe(2)
    expect(bucketFor("LCP", 999_999)).toBe(24)
    expect(bucketFor("CLS", 0.06)).toBe(4)
  })
})

describe("percentileFromHistogram", () => {
  it("returns null without samples", () => {
    expect(percentileFromHistogram("LCP", [], 0.75)).toBeNull()
  })

  it("reports the upper edge of the bucket holding the percentile", () => {
    const histogram = [
      { bucket: 9, samples: 70 },
      { bucket: 13, samples: 30 },
    ]
    expect(percentileFromHistogram("LCP", histogram, 0.5)).toBe(1200)
    expect(percentileFromHistogram("LCP", histogram, 0.75)).toBe(2500)
  })

  it("caps the top bucket at the last bound", () => {
    expect(percentileFromHistogram("LCP", [{ bucket: 24, samples: 1 }], 0.95)).toBe(30000)
  })
})

describe("templateOf", () => {
  it("keeps the first path segment", () => {
    expect(templateOf("/")).toBe("/")
    expect(templateOf("/apply/ssc-cgl")).toBe("/apply")
  })
})
