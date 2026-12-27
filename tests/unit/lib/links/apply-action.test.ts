import { describe, expect, it } from "vitest"
import { resolveApplyAction, type ApplyTargets } from "@/lib/links/apply-action"

const job = (over: Partial<ApplyTargets> = {}): ApplyTargets => ({
  applyMode: null, applyLink: null, applicationEmail: null, officialWebsite: "https://patna.nic.in/", officialLinks: [], ...over,
})
const form = { role: "application-form" as const, label: "", url: "https://patna.nic.in/form.pdf" }

describe("resolveApplyAction", () => {
  it("opens the exact application page", () => {
    expect(resolveApplyAction(job({ applyLink: "https://forms.gov.in/apply/12" }), "open")).toEqual({ kind: "online", url: "https://forms.gov.in/apply/12" })
  })

  it("never treats a PDF or a home page as the application page", () => {
    for (const applyLink of ["https://patna.nic.in/notice.pdf", "https://patna.nic.in/"]) {
      expect(resolveApplyAction(job({ applyLink }), "open")).toEqual({ kind: "website", url: "https://patna.nic.in/" })
    }
  })

  it("waits for the opening date of an online form", () => {
    expect(resolveApplyAction(job({ applyMode: "ONLINE" }), "upcoming")).toEqual({ kind: "opens-later" })
  })

  it("offers the form for offline jobs, even when an online link is stored", () => {
    expect(resolveApplyAction(job({ applyMode: "OFFLINE", applyLink: "https://a.gov.in/apply", officialLinks: [form] }), "open")).toEqual({ kind: "form", url: form.url })
  })

  it("supports email and walk-in", () => {
    expect(resolveApplyAction(job({ applyMode: "EMAIL", applicationEmail: "hr@x.gov.in" }), "open")).toEqual({ kind: "email", email: "hr@x.gov.in" })
    expect(resolveApplyAction(job({ applyMode: "WALK_IN" }), "none")).toEqual({ kind: "walk-in" })
  })

  it("shows nothing when applications are closed or no address is known", () => {
    expect(resolveApplyAction(job({ applyLink: "https://a.gov.in/apply" }), "closed")).toBeNull()
    expect(resolveApplyAction(job({ officialWebsite: null }), "open")).toBeNull()
  })
})
