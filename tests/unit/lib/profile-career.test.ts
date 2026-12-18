import { describe, expect, it } from "vitest"
import { ageOn, buildStrengthSteps, focusSides, interestRank, interestsFor, jobFocus, lakhsFromRupees, normalizeProfileResponse, rupeesFromLakhs } from "@/lib/profile"
import { profileUpdateSchema } from "@/lib/profile-schemas"

const base = { email: "a@b.co", id: "u1", name: "Asha Rao" }

describe("career paths", () => {
  it("computes age in years and months, respecting the day of month", () => {
    expect(ageOn("2000-05-20", new Date(2026, 4, 19))).toEqual({ years: 25, months: 11 })
    expect(ageOn("2000-05-20", new Date(2026, 4, 20))).toEqual({ years: 26, months: 0 })
    expect(ageOn("", new Date())).toBeNull()
    expect(ageOn("2999-01-01", new Date(2026, 0, 1))).toBeNull()
  })

  it("round-trips salary between lakhs and rupees", () => {
    expect(rupeesFromLakhs("4.5")).toBe(450000)
    expect(lakhsFromRupees(450000)).toBe("4.5")
    expect(rupeesFromLakhs("abc")).toBeNull()
    expect(lakhsFromRupees(null)).toBe("")
  })

  it("ranks the road you lean on first, defaulting to open", () => {
    expect(interestRank("active")).toBeGreaterThan(interestRank(null))
    expect(interestRank(null)).toBeGreaterThan(interestRank("paused"))
  })

  it("reads and stores what the member looks for", () => {
    expect(jobFocus({ govInterest: null, privateInterest: null })).toBeNull()
    expect(jobFocus({ govInterest: "paused", privateInterest: "paused" })).toBeNull()
    expect(jobFocus({ govInterest: "open", privateInterest: null })).toBe("both")
    for (const focus of ["government", "private", "both"] as const) expect(jobFocus(interestsFor(focus))).toBe(focus)
  })

  it("shows both sides until the member picks one, leaning side first", () => {
    expect(focusSides({ govInterest: null, privateInterest: null })).toEqual(["government", "private"])
    expect(focusSides({ govInterest: "open", privateInterest: "active" })).toEqual(["private", "government"])
    expect(focusSides(interestsFor("private"))).toEqual(["private"])
  })

  it("never asks a government candidate for private job details", () => {
    const p = normalizeProfileResponse({ ...base, ...interestsFor("government") })!
    const keys = buildStrengthSteps(p, { applications: 0, bookmarks: 0, comments: 0 }).map((s) => s.key)
    expect(keys).toContain("gov-path")
    expect(keys).not.toContain("private-path")
    expect(keys).not.toContain("resume")
  })

  it("gives members one strength step per kind of job", () => {
    const p = normalizeProfileResponse({ ...base, qualification: "Graduate", preferredStates: ["Bihar"], experienceYears: 0, skills: ["Excel"] })!
    const steps = buildStrengthSteps(p, { applications: 0, privateApplications: 1, bookmarks: 0, comments: 0 })
    const byKey = Object.fromEntries(steps.map((s) => [s.key, s.done]))
    expect(byKey["gov-path"]).toBe(true)
    expect(byKey["private-path"]).toBe(true)
    expect(byKey["tracker"]).toBe(true)
  })

  it("keeps fresher (0 years) distinct from unknown", () => {
    expect(normalizeProfileResponse({ ...base, experienceYears: 0 })!.experienceYears).toBe(0)
    expect(normalizeProfileResponse(base)!.experienceYears).toBeNull()
  })

  it("validates the private-road fields", () => {
    const ok = profileUpdateSchema.safeParse({ name: "Asha", language: "English", workModes: ["REMOTE"], jobTypes: ["INTERNSHIP"], experienceYears: 2, privateInterest: "active" })
    expect(ok.success).toBe(true)
    expect(profileUpdateSchema.safeParse({ name: "Asha", language: "English", workModes: ["MOON"] }).success).toBe(false)
    expect(profileUpdateSchema.safeParse({ name: "Asha", language: "English", skills: Array.from({ length: 21 }, (_, i) => `s${i}`) }).success).toBe(false)
  })
})
