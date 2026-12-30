import { describe, expect, it } from "vitest"
import { EXAM_RULES, examWindow, matchExam, relaxationYears } from "@/lib/tools/exam-rules"
import type { Person } from "@/lib/tools/person"

const graduate: Person = { birth: "2000-01-01", category: "UR", hasDisability: false, isExServiceman: false, study: "graduate", state: "" }
const rule = (id: string) => EXAM_RULES.find((entry) => entry.id === id)!
const verdict = (id: string, person: Partial<Person>) => matchExam(rule(id), { ...graduate, ...person }).verdict

describe("birth dates printed in the notices", () => {
  it.each([
    ["ssc-cgl-18-27", "1999-08-02", "2008-08-01"],
    ["ssc-cgl-20-30", "1996-08-02", "2006-08-01"],
    ["ssc-cgl-18-30", "1996-08-02", "2008-08-01"],
    ["ssc-cgl-18-32", "1994-08-02", "2008-08-01"],
    ["ssc-chsl", "1999-08-02", "2008-08-01"],
    ["ssc-steno-c", "1996-08-02", "2008-08-01"],
    ["ssc-steno-d", "1999-08-02", "2008-08-01"],
    ["ssc-police-si", "2001-08-02", "2006-08-01"],
    ["upsc-cse", "1994-08-02", "2005-08-01"],
    ["ibps-po", "1996-07-02", "2006-07-01"],
    ["ibps-clerk", "1998-08-02", "2006-08-01"],
  ])("%s", (id, from, to) => expect(examWindow(rule(id), graduate)).toEqual({ from, to }))
})

describe("matchExam", () => {
  it("turns away a person who has reached the limit, even by one day", () => {
    expect(verdict("ssc-cgl-18-27", { birth: "1999-08-01" })).toBe("no")
    expect(verdict("ssc-cgl-18-27", { birth: "1999-08-02" })).toBe("fits")
    expect(verdict("ibps-po", { birth: "1996-07-01" })).toBe("no")
    expect(verdict("ibps-po", { birth: "1996-07-02" })).toBe("fits")
  })

  it("adds category and disability years together", () => {
    const years = (category: Person["category"], hasDisability: boolean) => relaxationYears(rule("ssc-cgl-18-27"), { category, hasDisability })
    expect([years("UR", false), years("EWS", false), years("OBC", false), years("SC", false), years("UR", true), years("OBC", true), years("ST", true)]).toEqual([0, 0, 3, 5, 10, 13, 15])
    expect(verdict("ssc-cgl-18-27", { birth: "1996-08-02", category: "OBC" })).toBe("fits")
    expect(verdict("ssc-cgl-18-27", { birth: "1996-08-01", category: "OBC" })).toBe("no")
  })

  it("never extends the minimum age", () => {
    expect(verdict("ssc-cgl-18-27", { birth: "2008-08-02", category: "SC", hasDisability: true })).toBe("no")
  })

  it("sends unclear cases to the notice", () => {
    expect(verdict("ssc-cgl-18-27", { birth: "1985-01-01", isExServiceman: true })).toBe("check")
    expect(verdict("ssc-police-si", { birth: "1995-01-01", hasDisability: true })).toBe("check")
    expect(verdict("ssc-chsl", { birth: "2005-01-01", study: "iti" })).toBe("check")
    expect(verdict("ssc-chsl", { birth: "2005-01-01", study: "diploma" })).toBe("check")
  })

  it("needs the qualification", () => {
    expect(verdict("upsc-cse", { study: "class12" })).toBe("no")
    expect(verdict("ssc-chsl", { birth: "2005-01-01", study: "class12" })).toBe("fits")
  })

  it("estimates the next notice separately", () => {
    const match = matchExam(rule("ssc-cgl-18-27"), { ...graduate, birth: "1999-12-01" })
    expect([match.verdict, match.nextVerdict]).toEqual(["fits", "no"])
  })
})

it("gives every rule an official source that still has a review date", () => {
  for (const { id, source } of EXAM_RULES) {
    expect(new URL(source.url).hostname, id).toMatch(/(^|\.)(gov|nic)\.in$|(^|\.)ibps\.in$/)
    expect(source.reviewBy > source.checkedOn, id).toBe(true)
  }
})
