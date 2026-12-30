import { describe, expect, it } from "vitest"
import type { AgeRule, JobCriteria } from "@/lib/tools/job-criteria"
import { groupMatches, matchJob, matchJobs, type OpenJob } from "@/lib/tools/match-jobs"
import type { Person } from "@/lib/tools/person"

const TODAY = "2026-12-30"
const age = (rule: Partial<Extract<AgeRule, { kind: "limits" }>>): AgeRule => ({ kind: "limits", min: 18, max: 35, on: "2027-01-01", strict: false, ...rule })
const job = (criteria: Partial<JobCriteria>, rest: Partial<OpenJob> = {}): OpenJob => ({
  slug: "clerk", title: "Clerk", department: "Post", level: "CENTRAL", state: null, lastDate: "2027-01-10", ageText: null, studyText: null,
  criteria: { age: age({}), study: { kind: "level", level: "class12" }, conditions: [], ...criteria }, ...rest,
})
const person: Person = { birth: "2000-05-10", category: "UR", hasDisability: false, isExServiceman: false, study: "graduate", state: "bihar" }
const verdict = (criteria: Partial<JobCriteria>, who: Partial<Person> = {}, rest: Partial<OpenJob> = {}) => matchJob(job(criteria, rest), { ...person, ...who }, TODAY).verdict

describe("matchJob", () => {
  it("fits only when age and study are both clear", () => {
    expect(verdict({})).toBe("fits")
    expect(verdict({ age: { kind: "missing" } })).toBe("check")
    expect(verdict({ age: { kind: "unclear" } })).toBe("check")
    expect(verdict({ study: { kind: "unclear", lowest: null } })).toBe("check")
    expect(verdict({ conditions: ["experience"] })).toBe("check")
  })

  it("treats the year of the upper limit as unclear, unless the notice rules it out", () => {
    expect(verdict({}, { birth: "1991-06-01" })).toBe("check")
    expect(verdict({ age: age({ strict: true }) }, { birth: "1991-06-01" })).toBe("no")
    expect(verdict({}, { birth: "1990-06-01" })).toBe("no")
  })

  it("does not reject people whose category may get extra years", () => {
    expect(verdict({}, { birth: "1988-06-01", category: "SC" })).toBe("check")
    expect(verdict({}, { birth: "1978-06-01", category: "UR", hasDisability: true })).toBe("check")
    expect(verdict({}, { birth: "1970-06-01", isExServiceman: true })).toBe("check")
    expect(verdict({}, { birth: "1980-01-01", category: "SC" })).toBe("no")
  })

  it("rejects people below the minimum age or qualification", () => {
    expect(verdict({}, { birth: "2009-06-01" })).toBe("no")
    expect(verdict({}, { study: "class10" })).toBe("no")
    expect(verdict({ study: { kind: "unclear", lowest: "graduate" } }, { study: "class12" })).toBe("no")
  })

  it("asks to check when a minimum is missing or the counting day is not known", () => {
    expect(verdict({ age: age({ min: null }) }, { birth: "2008-06-01" })).toBe("check")
    expect(verdict({ age: age({ on: null }) }, { birth: "1992-06-01" })).toBe("check")
    expect(verdict({ age: age({ on: null }) })).toBe("fits")
  })

  it("asks to check a job of another state", () => {
    const state = { name: "Assam", slug: "assam" }
    expect(verdict({}, {}, { level: "STATE", state })).toBe("check")
    expect(verdict({}, { state: "assam" }, { level: "STATE", state })).toBe("fits")
  })
})

it("drops closed jobs, sorts by last date and groups the rest", () => {
  const jobs = [job({}, { slug: "late" }), job({}, { slug: "none", lastDate: null }), job({}, { slug: "soon", lastDate: TODAY }), job({}, { slug: "closed", lastDate: "2026-12-29" })]
  const matches = matchJobs(jobs, person, TODAY)
  expect(matches.map((match) => match.job.slug)).toEqual(["soon", "late", "none"])
  const groups = groupMatches([...matches, matchJob(job({ age: { kind: "missing" }, study: { kind: "missing" } }), person, TODAY), matchJob(job({ conditions: ["women"] }), person, TODAY)])
  expect([groups.fits.length, groups.ageFits.length, groups.noDetails.length]).toEqual([3, 1, 1])
})
