import { describe, expect, it } from "vitest"
import { bellLabel } from "@/components/layout/BellIcon"
import { countUnseen } from "@/lib/unseen-notices"

const dates = ["2026-12-28T10:00:00.000Z", "2026-12-27T10:00:00.000Z", "2026-12-26T10:00:00.000Z"]

describe("countUnseen", () => {
  it("counts everything before the first visit", () => expect(countUnseen(dates, "")).toBe(3))
  it("counts only notices after the last one seen", () => expect(countUnseen(dates, dates[1])).toBe(1))
  it("counts nothing when the newest was seen", () => expect(countUnseen(dates, dates[0])).toBe(0))
  it("handles an empty list", () => expect(countUnseen([], "")).toBe(0))
})

describe("bellLabel", () => {
  it.each([
    [0, "Notifications"],
    [1, "1 new notification"],
    [9, "9 new notifications"],
    [10, "9+ new notifications"],
  ])("reads %i as %s", (count, label) => expect(bellLabel(count)).toBe(label))
})
