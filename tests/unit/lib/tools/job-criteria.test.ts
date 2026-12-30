import { describe, expect, it } from "vitest"
import { readAge, readConditions, readStudy } from "@/lib/tools/job-criteria"

const LAST_DATE = "2026-12-31"
const limits = (min: number | null, max: number | null, on: string | null = null, strict = false) => ({ kind: "limits", min, max, on, strict })

describe("readAge, on wording from real listings", () => {
  it.each([
    ["18 to 35 years as on 01 January 2027", limits(18, 35, "2027-01-01")],
    ["Not less than 21 and not more than 35 years as on 01 January 2026", limits(21, 35, "2026-01-01")],
    ["21 to 35 years as on 01 January 2026 (relaxation as per government rules, maximum 45 years including relaxation)", limits(21, 35, "2026-01-01")],
    ["Minimum age 18 years and maximum age 44 years, reckoned as on 01/07/2026", limits(18, 44, "2026-07-01")],
    ["25 yrs to 42 yrs (as on 01.12.2026)", limits(25, 42, "2026-12-01")],
    ["Upper age limit of 32 years, with the closing date of application submission as the crucial date", limits(null, 32, LAST_DATE)],
    ["Completed 15 years and not completed 24 years of age, as on the cut-off date for receiving applications", limits(15, 24, LAST_DATE, true)],
    ["Must be below 65 years of age as on the date of commencement of the contractual engagement.", limits(null, 65, null, true)],
    ["Up to 69 years (as on interview date)", limits(null, 69)],
    ["Born between 02 Jan 2008 and 01 Jul 2010 (both dates inclusive)", { kind: "born", window: { from: "2008-01-02", to: "2010-07-01" } }],
    ["Born between 02 Jan 1998 and 01 Jul 2004", { kind: "born", window: { from: "1998-01-02", to: "2004-07-01" } }],
  ])("%s", (text, rule) => expect(readAge(text, LAST_DATE)).toEqual(rule))

  it.each([
    "Faculty: not exceeding 69 years; Senior Resident: not exceeding 45 years (as on date of walk-in interview)",
    "Not more than 64 years as on 01.01.2027; maximum age limit 65 years",
    "Maximum 40 years for unreserved women category, counted from the date of advertisement publication",
    "Not more than 45 years/not more than 65 years in case of retired persons",
    "18 to 42 years or 21 to 42 years depending on the post",
    "21 to 42 years (varies by post)",
    "Minimum 21 years; maximum as per category in the notification",
    "28 years as on 31.12.2025",
    "Unreserved (Male): 37 years, Backward Class: 40 years",
    "21 वर्ष से 35 वर्ष तक",
    "Born between 01 Nov 2005 and 01 May 2009 depending on the entry",
  ])("does not guess: %s", (text) => expect(readAge(text, LAST_DATE)).toEqual({ kind: "unclear" }))

  it("reports a listing without a limit", () => expect(readAge("  ", null)).toEqual({ kind: "missing" }))
})

describe("readStudy", () => {
  it.each([
    ["Graduate", "graduate"],
    ["Graduation from a recognised university", "graduate"],
    ["Degree from a recognized university or equivalent", "graduate"],
    ["Intermediate (12th) pass", "class12"],
    ["10th pass from a recognised board", "class10"],
  ])("%s", (text, level) => expect(readStudy(text)).toEqual({ kind: "level", level }))

  it.each([
    ["MBBS with PG", "graduate"],
    ["B.Com with at least 55%", "graduate"],
    ["Passed 10th class or equivalent and National Trade Certificate", null],
    ["Post Graduate degree in Social Work", "graduate"],
    ["Varies by post: Graduation in Law, 12th pass for helper", null],
    ["8-ம் வகுப்பு", null],
    ["CA", null],
    ["GNM / B.Sc. Nursing", "diploma"],
    ["ANM or B.Sc. Nursing", null],
    ["nrtpypah; gl;lg;gbg;G (B.Sc Nursing)", null],
  ])("does not guess: %s", (text, lowest) => expect(readStudy(text)).toEqual({ kind: "unclear", lowest }))
})

it("notices conditions beyond age and study", () => {
  const job = { title: "Anganwadi Sevika", summary: null, ageLimit: null, education: null, experience: "2 years" }
  expect(readConditions(job)).toEqual(["women", "experience"])
  expect(readConditions({ ...job, title: "Clerk", experience: null })).toEqual([])
})
