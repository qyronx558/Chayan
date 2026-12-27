import { describe, expect, it } from "vitest"
import { planFollowUps } from "@/lib/agents/follow-ups"
import { planJobChange, type PublishedJob } from "@/lib/agents/notice-changes"
import { RemovalBrake } from "@/lib/agents/removal-brake"
import { extraction } from "../ingest/fixtures"

const NOTICE = "https://patna.nic.in/corrigendum.pdf"
const job: PublishedJob = { status: "EXPIRED", startDate: null, lastDate: new Date("2026-11-30"), totalVacancies: 25, applyLink: null, officialLinks: null }

describe("planJobChange", () => {
  it("extends the last date, reopens the job and links the notice", () => {
    const plan = planJobChange(job, extraction({ noticeType: "extension", lastDate: "2026-12-15" }), NOTICE, "2026-12-01")
    expect(plan?.changes).toEqual({
      lastDate: new Date("2026-12-15"), status: "ACTIVE", officialLinks: [{ role: "corrigendum", label: "", url: NOTICE }],
    })
    expect(plan?.summary).toBe("Last date changed from 30 Nov 2026 to 15 Dec 2026.")
  })

  it("ignores an extension to an earlier date and a correction that changes nothing", () => {
    expect(planJobChange(job, extraction({ noticeType: "extension", lastDate: "2026-11-01" }), NOTICE, "2026-12-01")).toBeNull()
    expect(planJobChange(job, extraction({ noticeType: "corrigendum" }), NOTICE, "2026-12-01")).toBeNull()
  })
})

describe("planFollowUps", () => {
  const now = new Date("2026-12-01")
  it("watches for admit card, answer key and result around the exam", () => {
    const plans = planFollowUps({ startDate: null, lastDate: null, examDate: new Date("2027-01-31"), hasApplyLink: true, appliesOnline: true }, now)
    expect(plans.map((plan) => [plan.stage, plan.dueFrom.toISOString().slice(0, 10)])).toEqual([["ADMIT_CARD", "2027-01-10"], ["ANSWER_KEY", "2027-02-01"], ["RESULT", "2027-02-14"]])
  })
  it("watches for a missing application link and skips steps already over", () => {
    const plans = planFollowUps({ startDate: new Date("2026-12-10"), lastDate: new Date("2026-12-31"), examDate: new Date("2026-01-01"), hasApplyLink: false, appliesOnline: true }, now)
    expect(plans.map((plan) => plan.stage)).toEqual(["APPLY_LINK"])
  })
})

describe("RemovalBrake", () => {
  const allowed = (checked: number) => {
    const brake = new RemovalBrake(checked)
    let count = 0
    while (brake.allow()) count++
    return count
  }
  it("allows a fifth of the checked posts, at least 5 and at most 100", () => {
    expect([3, 50, 100_000].map(allowed)).toEqual([5, 10, 100])
  })
})
