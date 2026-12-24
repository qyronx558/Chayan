import { describe, expect, it } from "vitest"
import { isJobOpen } from "@/lib/jobs/open"

const lastDate = new Date("2026-12-24T00:00:00Z")

describe("isJobOpen", () => {
  it("stays open through the whole last date", () => {
    expect(isJobOpen({ status: "ACTIVE", lastDate }, new Date("2026-12-24T23:59:00Z"))).toBe(true)
    expect(isJobOpen({ status: "ACTIVE", lastDate }, new Date("2026-12-25T00:00:00Z"))).toBe(false)
  })

  it("is open without a last date, unless expired", () => {
    expect(isJobOpen({ status: "ACTIVE", lastDate: null })).toBe(true)
    expect(isJobOpen({ status: "EXPIRED", lastDate: null })).toBe(false)
  })
})
