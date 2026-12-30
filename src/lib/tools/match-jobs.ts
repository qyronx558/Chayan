import { addYears, ageOn, birthWindow, formatDay, isInWindow, type BirthWindow, type IsoDay } from "@/lib/tools/age"
import type { AgeRule, JobCriteria, SpecialCondition, StudyRule } from "@/lib/tools/job-criteria"
import { combine, covers, studyLabel, studyRank, type Finding, type Person, type Verdict } from "@/lib/tools/person"

/** One open job as sent to the browser, where the matching happens. */
export interface OpenJob {
  slug: string
  title: string
  department: string
  level: "CENTRAL" | "STATE" | "DISTRICT"
  state: { name: string; slug: string } | null
  lastDate: IsoDay | null
  criteria: JobCriteria
  /** The listing's own words, shortened, so the reader can judge an unclear rule. */
  ageText: string | null
  studyText: string | null
}

export interface JobMatch {
  job: OpenJob
  verdict: Verdict
  findings: Finding[]
  /** Our listing holds neither an age limit nor a qualification. */
  hasNoDetails: boolean
  ageFits: boolean
}

/** Most years any usual relaxation adds, state rules included. Past this a "no" is safe. */
const WIDEST_RELAXATION = { none: 0, category: 10, disability: 20 }
/** Widows, government staff and other groups can get more time even without a category. */
const SPECIAL_GROUPS = "Some groups, such as government employees or widows, can get extra years."

const check = (reason: string): Finding => ({ verdict: "check", reason })
const fits = (reason: string): Finding => ({ verdict: "fits", reason })
const no = (reason: string): Finding => ({ verdict: "no", reason })

function widestRelaxation(person: Person): number {
  if (person.hasDisability) return WIDEST_RELAXATION.disability
  return person.category === "UR" || person.category === "EWS" ? WIDEST_RELAXATION.none : WIDEST_RELAXATION.category
}

function windowFinding(window: BirthWindow, person: Person): Finding {
  if (isInWindow(person.birth, window)) return fits("Your birth date is inside the range in the notice.")
  if (window.to !== null && person.birth > window.to) return no("You are younger than the notice allows.")
  if (person.isExServiceman) return check("Ex-servicemen can get extra years. See the notice.")
  const widest = widestRelaxation(person)
  const widened = { from: window.from && addYears(window.from, -widest), to: window.to }
  if (isInWindow(person.birth, widened)) return check("You are over the general age limit. See if the notice gives your category extra years.")
  return no(`You are over the age limit. ${SPECIAL_GROUPS}`)
}

type Limits = Extract<AgeRule, { kind: "limits" }>

/** Notices differ on whether "35 years" ends on the 35th birthday or lasts until the 36th. */
function limitsFinding(rule: Limits, person: Person, on: IsoDay): Finding {
  const age = ageOn(person.birth, on)
  if (rule.max !== null && !rule.strict && age?.years === rule.max) {
    return check(`You are ${rule.max} on ${formatDay(on)}, right at the limit. The notice decides if that is allowed.`)
  }
  if (rule.min === null && (age === null || age.years < 21)) return check("Our listing shows no minimum age. See the notice.")
  const finding = windowFinding(birthWindow(rule.min, rule.max, on), person)
  return finding.verdict === "fits" ? fits(`Your age fits ${limitText(rule)}.`) : finding
}

function limitText(rule: Limits): string {
  if (rule.min !== null && rule.max !== null) return `${rule.min} to ${rule.max} years`
  return rule.max !== null ? `the limit of ${rule.max} years` : `the minimum of ${rule.min} years`
}

function ageFinding(rule: AgeRule, person: Person, today: IsoDay): Finding {
  if (rule.kind === "missing") return check("Our listing has no age limit. See the notice.")
  if (rule.kind === "unclear") return check("The age limit differs by post or person. See the notice.")
  if (rule.kind === "born") return windowFinding(rule.window, person)
  if (rule.on) return limitsFinding(rule, person, rule.on)
  return unknownDayFinding(rule, person, today)
}

/** Without a printed day, the answer counts only if it holds for a year either side. */
function unknownDayFinding(rule: Limits, person: Person, today: IsoDay): Finding {
  const [earlier, later] = [addYears(today, -1), addYears(today, 1)].map((day) => limitsFinding(rule, person, day))
  if (earlier.verdict === later.verdict) return later
  return check("You are close to the age limit and our listing does not say on which day age is counted.")
}

function studyFinding(rule: StudyRule, person: Person): Finding {
  if (rule.kind === "missing") return check("Our listing has no qualification. See the notice.")
  if (rule.kind === "level") {
    if (covers(person.study, rule.level)) return fits(`${studyLabel(rule.level)} is needed and you have it.`)
    if (studyRank(person.study) < studyRank(rule.level)) return no(`${studyLabel(rule.level)} is needed.`)
    return check(`${studyLabel(rule.level)} is needed. See if yours counts as equal.`)
  }
  if (rule.lowest && studyRank(person.study) < studyRank(rule.lowest)) return no(`At least ${studyLabel(rule.lowest)} is needed.`)
  return check("A certain subject, course or post-wise qualification is needed. Read the notice's wording.")
}

const CONDITION_REASONS: Record<SpecialCondition, string> = {
  departmental: "This may be only for people already in the department.",
  women: "Some or all posts may be for women, or have different limits for them.",
  reserved: "This may be only for certain groups.",
  retired: "This may be meant for retired staff, or have different limits for them.",
  experience: "Work experience is asked for.",
}

/** State and district jobs often reserve posts or age relaxation for residents. */
function placeFinding(job: OpenJob, person: Person): Finding | null {
  if (job.level === "CENTRAL" || !job.state || person.state === job.state.slug) return null
  return check(`This is a ${job.state.name} job. Residents may be preferred or required.`)
}

export function matchJob(job: OpenJob, person: Person, today: IsoDay): JobMatch {
  const { age, study, conditions } = job.criteria
  const place = placeFinding(job, person)
  const ageResult = ageFinding(age, person, today)
  const findings = [
    ageResult,
    studyFinding(study, person),
    ...conditions.map((condition) => check(CONDITION_REASONS[condition])),
    ...(place ? [place] : []),
  ]
  return { job, findings, verdict: combine(findings), hasNoDetails: age.kind === "missing" && study.kind === "missing", ageFits: ageResult.verdict === "fits" }
}

const NO_DATE = "9999-12-31"

/** Open on `today`, matched, soonest last date first. */
export function matchJobs(jobs: OpenJob[], person: Person, today: IsoDay): JobMatch[] {
  return jobs
    .filter((job) => job.lastDate === null || job.lastDate >= today)
    .map((job) => matchJob(job, person, today))
    .sort((a, b) => (a.job.lastDate ?? NO_DATE).localeCompare(b.job.lastDate ?? NO_DATE))
}

export interface JobGroups {
  fits: JobMatch[]
  /** The age fits and nothing rules the person out, but something is left to confirm. */
  ageFits: JobMatch[]
  check: JobMatch[]
  noDetails: JobMatch[]
  no: JobMatch[]
}

export function groupMatches(matches: JobMatch[]): JobGroups {
  const groups: JobGroups = { fits: [], ageFits: [], check: [], noDetails: [], no: [] }
  for (const match of matches) groups[groupOf(match)].push(match)
  return groups
}

function groupOf(match: JobMatch): keyof JobGroups {
  if (match.verdict !== "check") return match.verdict
  if (match.hasNoDetails) return "noDetails"
  return match.ageFits ? "ageFits" : "check"
}
