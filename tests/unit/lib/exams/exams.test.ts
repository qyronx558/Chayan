import { describe, expect, it } from "vitest"
import { estimateRelease, upcomingCycle } from "@/lib/exams/estimate"
import { examStage, stageHeadline, type ExamEventFacts } from "@/lib/exams/stage"

const release = (day: string) => ({ year: Number(day.slice(0, 4)), releasedOn: new Date(day) })
const releases = ["2022-03-31", "2023-03-31", "2024-03-31", "2025-03-29", "2026-03-29"].map(release)
const iso = (date: Date) => date.toISOString().slice(0, 10)

const event = (over: Partial<ExamEventFacts> = {}): ExamEventFacts => ({
  kind: "RESULT", cycleYear: 2027, officialDate: null, officialNoticeUrl: null, releasedAt: null, releaseUrl: null, releases, ...over,
})

describe("estimateRelease", () => {
  it("gives a range around the usual day", () => {
    const range = estimateRelease(releases, 2027)!
    expect([iso(range.from), iso(range.to), range.years]).toEqual(["2027-03-28", "2027-04-03", 5])
  })

  it("would have contained the real date of a year it has not seen", () => {
    const range = estimateRelease(releases.slice(0, 4), 2026)!
    expect(range.from <= new Date("2026-03-29") && new Date("2026-03-29") <= range.to).toBe(true)
  })

  it("stretches to last year's day when the date has moved", () => {
    const range = estimateRelease(["2023-05-12", "2024-05-13", "2025-05-13", "2026-04-15"].map(release), 2027)!
    expect([iso(range.from), iso(range.to)]).toEqual(["2027-04-15", "2027-05-16"])
  })

  it("makes no guess while last year's date is unknown", () => {
    expect(estimateRelease(["2022-07-22", "2023-05-12", "2024-05-13", "2025-05-13"].map(release), 2027)).toBeNull()
  })

  it("makes no guess when the last year broke the pattern", () => {
    expect(estimateRelease([...releases.slice(0, 4), release("2026-08-20")], 2027)).toBeNull()
  })

  it("ignores one unusual year", () => {
    const range = estimateRelease([release("2020-05-26"), ...releases], 2027)!
    expect(range.years).toBe(5)
  })

  it("makes no guess from too few years or without a pattern", () => {
    expect(estimateRelease(releases.slice(0, 2), 2027)).toBeNull()
    expect(estimateRelease(["2022-01-05", "2023-06-10", "2024-11-20"].map(release), 2027)).toBeNull()
    expect(estimateRelease([], 2027)).toBeNull()
  })

  it("does not use dates of the cycle it predicts", () => {
    expect(estimateRelease(releases.slice(2), 2026)).toBeNull()
  })
})

describe("upcomingCycle", () => {
  it("skips a cycle that is already over even when its date is not known", () => {
    expect(upcomingCycle(releases.slice(0, 4), new Date("2026-12-27"))).toBe(2027)
    expect(upcomingCycle(releases.slice(0, 4), new Date("2026-02-01"))).toBe(2026)
    expect(upcomingCycle(releases, new Date("2026-12-27"))).toBe(2027)
  })
})

describe("examStage", () => {
  const headline = (over: Partial<ExamEventFacts>, now: string) => stageHeadline(examStage(event(over), new Date(now)), "RESULT")

  it("says expected before the window has passed", () => {
    expect(headline({}, "2026-12-27")).toBe("Expected: 28 Mar 2027 to 03 Apr 2027")
    expect(headline({}, "2027-04-03T12:00:00Z")).toMatch(/^Expected/)
  })
  it("says not released once the window has passed", () => {
    expect(headline({}, "2027-04-04T12:00:00Z")).toBe("Not released yet")
  })
  it("prefers the official date to the estimate", () => {
    expect(headline({ officialDate: new Date("2027-04-10") }, "2027-04-05")).toBe("Official date: 10 Apr 2027")
  })
  it("never says out without an official release", () => {
    expect(headline({ officialDate: new Date("2027-04-01") }, "2027-05-01")).not.toMatch(/out/i)
    expect(headline({ releasedAt: new Date("2027-04-01"), releaseUrl: "https://x.gov.in" }, "2027-05-01")).toBe("Result is out")
  })
  it("makes no guess without history", () => {
    expect(headline({ releases: [] }, "2026-12-27")).toBe("Date not announced")
  })
})
