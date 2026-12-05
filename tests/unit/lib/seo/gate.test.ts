import { describe, expect, it } from "vitest"
import { gateScore, passesGate } from "@/lib/seo/gate"
import { ungroundedFacts } from "@/lib/seo/ai"
import { normalizePath } from "@/lib/seo/content-ops"
import { toPath } from "@/lib/seo/gsc"

const goodJob = {
  title: "Bihar Police Constable Recruitment 2026 Notification Out",
  summary: "Bihar Police has announced 19,838 constable posts. Candidates who passed class 12 can apply online until 30 December 2026 on the official website.",
  totalVacancies: 19838,
  education: "12th pass",
  ageLimit: "18-25 years",
  applicationFee: "Rs 675",
  selectionProcess: "Written exam, PET",
  lastDate: "2099-12-30",
  officialNotification: "https://csbc.bih.nic.in/notice.pdf",
}

describe("SEO quality gate", () => {
  it("scores bot rows and lets good ones through", () => {
    expect(gateScore("jobs", goodJob)).toBeGreaterThanOrEqual(80)
    expect(passesGate("jobs", goodJob, { enabled: true, minScore: 60 })).toBe(true)
  })
  it("holds thin rows when enabled", () => {
    const thin = { title: "Job", lastDate: null }
    expect(passesGate("jobs", thin, { enabled: true, minScore: 60 })).toBe(false)
    expect(passesGate("jobs", thin, { enabled: false, minScore: 60 })).toBe(true)
  })
  it("ignores unknown kinds", () => {
    expect(gateScore("weird", {})).toBeNull()
    expect(passesGate("weird", {}, { enabled: true, minScore: 99 })).toBe(true)
  })
})

describe("misc helpers", () => {
  it("finds numbers the model invented", () => {
    expect(ungroundedFacts("14,582 posts, apply by 31 December 2026, fee Rs 500", "14582 posts. Last date 31 December 2026.")).toEqual(["14,582", "500"])
  })
  it("normalises redirect paths", () => {
    expect(normalizePath("https://x.com/apply/a/")).toBe("/apply/a")
    expect(normalizePath("apply//a")).toBe("/apply//a")
    expect(normalizePath("/")).toBe("/")
  })
  it("maps Search Console URLs to paths on our host only", () => {
    expect(toPath("https://www.site.com/apply/x/", "https://site.com")).toBe("/apply/x")
    expect(toPath("https://other.com/apply/x", "https://site.com")).toBeNull()
  })
})

describe("job link suggestions", () => {
  it("rejects weak matches and different years", async () => {
    const { linkSuggestionOk } = await import("@/lib/seo/content-ops")
    expect(linkSuggestionOk("SSC CGL 2026 Result", "SSC CGL 2026 Notification", 0.39)).toBe(true)
    expect(linkSuggestionOk("SSC CGL 2025 Result", "SSC CGL 2026 Notification", 0.5)).toBe(false)
    expect(linkSuggestionOk("SSC CGL Result", "SSC CGL 2026 Notification", 0.2)).toBe(false)
    expect(linkSuggestionOk("SSC CGL Result", null, 0.9)).toBe(false)
  })
})
