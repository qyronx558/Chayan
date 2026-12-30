import { parseIndianDate, toAsciiDigits } from "@/lib/dates"
import type { BirthWindow, IsoDay } from "@/lib/tools/age"
import { studyRank, type StudyLevel } from "@/lib/tools/person"

/**
 * Reads the age and study text of a listed job. It must never sound surer than
 * the text: anything with more than one limit, or words it does not know, is
 * reported as unclear and the visitor is sent to the notice.
 */
export type AgeRule =
  | { kind: "missing" }
  | { kind: "unclear" }
  | { kind: "born"; window: BirthWindow }
  | { kind: "limits"; min: number | null; max: number | null; on: IsoDay | null; /** The notice says "below" or "not completed" the maximum. */ strict: boolean }

export type StudyRule =
  | { kind: "missing" }
  | { kind: "unclear"; /** Lowest level named, below which nobody qualifies. */ lowest: StudyLevel | null }
  | { kind: "level"; level: StudyLevel }

/** Conditions beyond age and study that decide who may apply. */
export type SpecialCondition = "departmental" | "women" | "experience" | "reserved" | "retired"

export interface JobCriteria {
  age: AgeRule
  study: StudyRule
  conditions: SpecialCondition[]
}

export interface JobText {
  title: string
  summary: string | null
  ageLimit: string | null
  education: string | null
  experience: string | null
}

const MIN_WORKING_AGE = 14
const MAX_WORKING_AGE = 75
const DATE = String.raw`(?:\d{1,2}(?:st|nd|rd|th)?[\s./-]+(?:\d{1,2}|[a-z]{3,9})\.?,?[\s./-]+\d{4}|[a-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})`
const PLAIN_TAGS = /<[^>]*>/g

const plain = (text: string) => toAsciiDigits(text.replace(PLAIN_TAGS, " ")).replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().toLowerCase()

/** Words that mean the text holds different limits for different people or posts. */
const SEVERAL_LIMITS = /\b(var(y|ies)|depend(s|ing)|post-?wise|respectively|women|woman|female|male|men|retired|others?|unreserved|different|categor(y|ies)|completed 5\d|for (?!the\b|entry\b|receipt\b|receiving\b|application))\b|[;/]|:.*:/

function readBirthWindow(text: string): AgeRule | null {
  if (!/\bborn\b/.test(text)) return null
  const dates = text.match(new RegExp(DATE, "g")) ?? []
  const [from, to] = dates.map((date) => parseIndianBirthDate(date))
  const isOneRange = dates.length === 2 && from && to && from < to && !/\b(depend|var(y|ies)|entry)/.test(text)
  return isOneRange ? { kind: "born", window: { from, to } } : { kind: "unclear" }
}

/** parseIndianDate accepts notice years from 2000 on; birth years can be earlier. */
function parseIndianBirthDate(raw: string): IsoDay | null {
  const year = raw.match(/\d{4}$/)?.[0]
  if (!year) return null
  if (Number(year) >= 2000) return parseIndianDate(raw)
  const shifted = parseIndianDate(raw.replace(/\d{4}$/, String(Number(year) + 100)))
  return shifted && shifted.replace(/^\d{4}/, year)
}

const LIMIT_PATTERNS: { pattern: RegExp; read: (numbers: number[]) => { min: number | null; max: number | null } }[] = [
  { pattern: /(\d{2}) ?(?:yrs?\.?|years?)? ?(?:to|-|–) ?(\d{2}) ?(?:yrs?|years?)/, read: ([min, max]) => ({ min, max }) },
  { pattern: /between (\d{2}) and (\d{2}) years/, read: ([min, max]) => ({ min, max }) },
  { pattern: /(?:not (?:be )?(?:less than|below)|minimum|min:?)(?: age)?(?: of)? ?(\d{2})(?: ?years?)?(?: of age)?,? ?(?:and )?(?:not (?:be )?more than|above|maximum|max:?)(?: age)?(?: of)? ?(\d{2}) ?years?/, read: ([min, max]) => ({ min, max }) },
  { pattern: /completed (\d{2}) years? and not completed (\d{2}) years?/, read: ([min, max]) => ({ min, max }) },
  { pattern: /(?:not (?:be )?more than|not exceeding|up ?to|below|maximum(?: age)?(?: limit)?(?: of)?|upper age limit(?: of)?|max:?) ?(\d{2}) ?(?:years?|yrs?)/, read: ([max]) => ({ min: null, max }) },
]

function readLimits(text: string, applyBy: IsoDay | null): AgeRule {
  const withoutRelaxation = text.replace(/\([^)]*relax[^)]*\)/g, " ")
  const dates = withoutRelaxation.match(new RegExp(DATE, "g")) ?? []
  const sentence = withoutRelaxation.replace(new RegExp(DATE, "g"), " ").replace(/\b(19|20)\d{2}\b/g, " ").replace(/\s+/g, " ")
  if (dates.length > 1 || SEVERAL_LIMITS.test(sentence)) return { kind: "unclear" }
  for (const { pattern, read } of LIMIT_PATTERNS) {
    const match = sentence.match(pattern)
    if (!match) continue
    const limits = read(match.slice(1).map(Number))
    if (/\d/.test(sentence.replace(match[0], " ")) || !areSensible(limits)) return { kind: "unclear" }
    const strict = /\bbelow\b|not completed/.test(match[0])
    return { kind: "limits", ...limits, on: dates[0] ? parseIndianDate(dates[0]) : closingDay(sentence, applyBy), strict }
  }
  return { kind: "unclear" }
}

/** Some notices count age on the closing date instead of printing a day. */
const closingDay = (sentence: string, applyBy: IsoDay | null) => (/closing date|last date|cut-off date for receiving/.test(sentence) ? applyBy : null)

function areSensible({ min, max }: { min: number | null; max: number | null }): boolean {
  const isAge = (value: number | null) => value === null || (value >= MIN_WORKING_AGE && value <= MAX_WORKING_AGE)
  return isAge(min) && isAge(max) && (min === null || max === null || min < max)
}

export function readAge(ageLimit: string | null, applyBy: IsoDay | null): AgeRule {
  const text = plain(ageLimit ?? "")
  if (!text) return { kind: "missing" }
  return readBirthWindow(text) ?? readLimits(text, applyBy)
}

const LEVEL_WORDS: [StudyLevel, RegExp][] = [
  ["postgraduate", /post-? ?graduat|master'?s?\b|\bm\.? ?(sc|a|com|tech|b\.?a|d|s)\b|\bp\.?g\.?\b|ph\.? ?d|\bdnb\b/],
  ["graduate", /(?<!post )(?<!post-)(?<!post)graduat|bachelor|\bdegree\b|\bb\.? ?(sc|a|com|e|tech|ed)\b|m\.?b\.?b\.?s|snatak/],
  ["diploma", /diploma|\bg\.?n\.?m\b/],
  ["iti", /\biti\b|i\.t\.i|national trade certificate|\bntc\b/],
  ["class12", /\b12(th)?\b|10 ?\+ ?2|\bxii\b|intermediate|higher secondary|senior secondary/],
  ["class10", /\b10(th)?\b(?! ?\+)|\bclass x\b|matric|secondary school|\bsslc\b/],
  ["class8", /\b(8|5)(th)?\b|\bviii\b|\bliterate\b|middle school/],
]

/** Every word a general requirement may use. One unknown word (a subject, a mark, a licence) makes it unclear. */
const GENERAL_WORDS = new Set(
  ("a an any the or in of from by with and passed pass must have possess hold minimum essential educational qualification is should candidate candidates be " +
    "degree graduate graduation bachelor bachelors bachelor's snatak uttirn class standard std th 10th 12th 10 12 2 x xii 8th viii matric matriculation intermediate higher senior secondary examination exam " +
    "equivalent recognised recognized university institute institution board school discipline stream subject certificate").split(" "),
)

export function readStudy(education: string | null): StudyRule {
  const text = plain(education ?? "")
  if (!text) return { kind: "missing" }
  const named = LEVEL_WORDS.filter(([, pattern]) => pattern.test(text)).map(([level]) => level)
  if (named.length === 0) return { kind: "unclear", lowest: null }
  const words = text.replace(/[^a-z0-9']+/g, " ").trim().split(" ")
  const isGeneral = named.length === 1 && words.every((word) => GENERAL_WORDS.has(word))
  if (isGeneral) return { kind: "level", level: named[0] }
  return { kind: "unclear", lowest: lowestLevel(named, text) }
}

/** Another script, a broken font ("gl;lk;") or a course of no fixed level can hide a lower one. */
const HIDES_LEVEL = /[^\u0000-\u024f\u2000-\u206f\u20b9]|[a-z];[a-z,]|experience|varies|certificate|\ba\.?n\.?m\b/

/** The lowest level named, or null when the text may accept less than it seems to. */
function lowestLevel(named: StudyLevel[], text: string): StudyLevel | null {
  if (HIDES_LEVEL.test(text)) return null
  return named.reduce((lowest, level) => (studyRank(level) < studyRank(lowest) ? level : lowest))
}

const CONDITION_WORDS: [SpecialCondition, RegExp][] = [
  ["departmental", /departmental|\bldce\b|\bgdce\b|serving (personnel|employees|government)|on deputation|in-service/],
  ["women", /\b(women|woman|female|mahila|sahayika|sevika|anganwadi)\b/],
  ["reserved", /sports? quota|disabled backlog|backlog|only for (sc|st|obc|pwd|pwbd)|ex-?servicem[ae]n only|\bncc\b/],
  ["retired", /\bretired\b/],
]

export function readConditions(job: JobText): SpecialCondition[] {
  const text = plain([job.title, job.summary ?? "", job.ageLimit ?? "", job.education ?? ""].join(" . "))
  const found = CONDITION_WORDS.filter(([, pattern]) => pattern.test(text)).map(([condition]) => condition)
  const needsExperience = Boolean(job.experience?.trim()) || /\bexperience\b/.test(text)
  return needsExperience ? [...found, "experience"] : found
}

export function readCriteria(job: JobText, applyBy: IsoDay | null): JobCriteria {
  return { age: readAge(job.ageLimit, applyBy), study: readStudy(job.education), conditions: readConditions(job) }
}
