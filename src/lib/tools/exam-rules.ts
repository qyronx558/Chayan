import { addYears, birthWindow, formatDay, isInWindow, type BirthWindow, type IsoDay } from "@/lib/tools/age"
import { NOTICES } from "@/lib/tools/notices"
import { combine, covers, studyLabel, studyRank, type Category, type Finding, type Person, type StudyLevel, type Verdict } from "@/lib/tools/person"
import type { RuleSource } from "@/lib/tools/source"

/**
 * Only rules read in the official notice belong here. When a new notice comes
 * out, replace the rule and its source together. An exam whose notice could not
 * be opened is left out: no entry is better than a guess.
 */
export interface ExamRule {
  id: string
  exam: string
  /** Posts this age band is for, when the exam has more than one. */
  posts: string | null
  cycle: string
  minAge: number
  maxAge: number
  ageOn: IsoDay
  study: StudyLevel
  relaxation: { OBC: number; SCST: number; disability: number | null }
  note: string | null
  source: RuleSource
}

const CENTRAL = { OBC: 3, SCST: 5, disability: 10 }

const ON_1_AUG = { cycle: "2026", ageOn: "2026-08-01", relaxation: CENTRAL } as const
const CGL_BASE = { ...ON_1_AUG, exam: "SSC CGL", study: "graduate", source: NOTICES.cgl } as const

export const EXAM_RULES: ExamRule[] = [
  { ...ON_1_AUG, id: "upsc-cse", exam: "UPSC Civil Services", posts: null, minAge: 21, maxAge: 32, study: "graduate", note: "The number of attempts is also limited for some categories.", source: NOTICES.cse },
  { ...CGL_BASE, id: "ssc-cgl-18-27", posts: "Auditor, Accountant and other 18 to 27 posts", minAge: 18, maxAge: 27, note: null },
  { ...CGL_BASE, id: "ssc-cgl-18-30", posts: "Assistant Audit Officer and other 18 to 30 posts", minAge: 18, maxAge: 30, note: null },
  { ...CGL_BASE, id: "ssc-cgl-20-30", posts: "Posts with a 20 to 30 limit", minAge: 20, maxAge: 30, note: null },
  { ...CGL_BASE, id: "ssc-cgl-18-32", posts: "Posts with an 18 to 32 limit", minAge: 18, maxAge: 32, note: "Some of these posts also need Statistics or Mathematics." },
  { ...ON_1_AUG, id: "ssc-chsl", exam: "SSC CHSL", posts: null, minAge: 18, maxAge: 27, study: "class12", note: "Some Data Entry Operator posts need Class 12 with Science and Mathematics.", source: NOTICES.chsl },
  { ...ON_1_AUG, id: "ssc-steno-c", exam: "SSC Stenographer", posts: "Grade C", minAge: 18, maxAge: 30, study: "class12", note: "A stenography skill test follows the written exam.", source: NOTICES.steno },
  { ...ON_1_AUG, id: "ssc-steno-d", exam: "SSC Stenographer", posts: "Grade D", minAge: 18, maxAge: 27, study: "class12", note: "A stenography skill test follows the written exam.", source: NOTICES.steno },
  { ...ON_1_AUG, id: "ssc-police-si", exam: "SSC Sub-Inspector", posts: "Delhi Police and central armed police forces", minAge: 20, maxAge: 25, study: "graduate", relaxation: { ...CENTRAL, disability: null }, note: "Height, chest and fitness standards also apply.", source: NOTICES.policeSi },
  { id: "ibps-po", exam: "IBPS PO", posts: null, cycle: "2026", minAge: 20, maxAge: 30, ageOn: "2026-07-01", study: "graduate", relaxation: CENTRAL, note: null, source: NOTICES.ibpsPo },
  { ...ON_1_AUG, id: "ibps-clerk", exam: "IBPS Clerk (Customer Service Associate)", posts: null, minAge: 20, maxAge: 28, study: "graduate", note: "You must know the local language of the state you apply for.", source: NOTICES.ibpsCsa },
]

export type AgeGroup = Pick<Person, "category" | "hasDisability">

const categoryYears = (rule: ExamRule, category: Category): number => {
  if (category === "OBC") return rule.relaxation.OBC
  return category === "SC" || category === "ST" ? rule.relaxation.SCST : 0
}

/** Category and disability relaxations add up: 13 years for PwBD (OBC), 15 for PwBD (SC/ST). */
export function relaxationYears(rule: ExamRule, person: AgeGroup): number {
  return categoryYears(rule, person.category) + (person.hasDisability ? rule.relaxation.disability ?? 0 : 0)
}

export function examWindow(rule: ExamRule, person: AgeGroup): BirthWindow {
  return birthWindow(rule.minAge, rule.maxAge + relaxationYears(rule, person), rule.ageOn)
}

/** The same limits one year later: only a guess at the next notice. */
export function nextCycle(rule: ExamRule): ExamRule {
  return { ...rule, cycle: String(Number(rule.cycle) + 1), ageOn: addYears(rule.ageOn, 1) }
}

function ageFinding(rule: ExamRule, person: Person): Finding {
  const window = examWindow(rule, person)
  const limit = rule.maxAge + relaxationYears(rule, person)
  if (window.to !== null && person.birth > window.to) return { verdict: "no", reason: `You are under ${rule.minAge} on ${formatDay(rule.ageOn)}.` }
  if (isInWindow(person.birth, window)) return withinLimit(rule, person, limit)
  if (person.isExServiceman) return { verdict: "check", reason: "Ex-servicemen get extra years based on their service. The notice gives the exact rule." }
  if (person.hasDisability && rule.relaxation.disability === null) return { verdict: "check", reason: "The notice lists no age relaxation for disability in these posts." }
  return { verdict: "no", reason: `You have reached ${limit}, the upper limit for you, by ${formatDay(rule.ageOn)}.` }
}

function withinLimit(rule: ExamRule, person: Person, limit: number): Finding {
  const extra = relaxationYears(rule, person)
  const needsExtra = !isInWindow(person.birth, birthWindow(rule.minAge, rule.maxAge, rule.ageOn))
  if (!needsExtra) return { verdict: "fits", reason: `Your age is within ${rule.minAge} to ${rule.maxAge} on ${formatDay(rule.ageOn)}.` }
  return { verdict: "fits", reason: `Your age is within the limit with ${extra} extra years (up to ${limit}). You need a valid certificate.` }
}

function studyFinding(rule: ExamRule, person: Person): Finding {
  const needed = studyLabel(rule.study)
  if (covers(person.study, rule.study)) return { verdict: "fits", reason: `${needed} is needed and you have it.` }
  if (studyRank(person.study) < studyRank(rule.study)) return { verdict: "no", reason: `${needed} is needed.` }
  return { verdict: "check", reason: `${needed} or an equal qualification is needed.` }
}

export interface ExamMatch {
  rule: ExamRule
  verdict: Verdict
  findings: Finding[]
  /** Answer if the next notice keeps the same limits and date. */
  nextVerdict: Verdict
}

export function matchExam(rule: ExamRule, person: Person): ExamMatch {
  const study = studyFinding(rule, person)
  const findings = [ageFinding(rule, person), study]
  return { rule, findings, verdict: combine(findings), nextVerdict: combine([ageFinding(nextCycle(rule), person), study]) }
}
