import type { IsoDay } from "@/lib/tools/age"

export const CATEGORIES = [
  { value: "UR", label: "General" },
  { value: "EWS", label: "EWS" },
  { value: "OBC", label: "OBC (non-creamy layer)" },
  { value: "SC", label: "SC" },
  { value: "ST", label: "ST" },
] as const
export type Category = (typeof CATEGORIES)[number]["value"]

/** `covers` lists what a holder has certainly passed: an ITI does not prove Class 12, a degree does not prove a diploma. */
export const STUDY_LEVELS = [
  { value: "class8", label: "Class 8", rank: 1, covers: ["class8"] },
  { value: "class10", label: "Class 10", rank: 2, covers: ["class8", "class10"] },
  { value: "iti", label: "ITI", rank: 3, covers: ["class8", "class10", "iti"] },
  { value: "class12", label: "Class 12", rank: 3, covers: ["class8", "class10", "class12"] },
  { value: "diploma", label: "Diploma", rank: 4, covers: ["class8", "class10", "diploma"] },
  { value: "graduate", label: "Graduate", rank: 5, covers: ["class8", "class10", "class12", "graduate"] },
  { value: "postgraduate", label: "Postgraduate", rank: 6, covers: ["class8", "class10", "class12", "graduate", "postgraduate"] },
] as const
export type StudyLevel = (typeof STUDY_LEVELS)[number]["value"]

export interface Person {
  birth: IsoDay
  category: Category
  hasDisability: boolean
  isExServiceman: boolean
  study: StudyLevel
  /** Slug of the home state; empty when not given. */
  state: string
}

export type Verdict = "fits" | "check" | "no"

export interface Finding {
  verdict: Verdict
  reason: string
}

const studyOf = (value: StudyLevel) => STUDY_LEVELS.find((level) => level.value === value)!

export const studyRank = (value: StudyLevel): number => studyOf(value).rank
export const studyLabel = (value: StudyLevel): string => studyOf(value).label
export const covers = (held: StudyLevel, needed: StudyLevel): boolean => (studyOf(held).covers as readonly string[]).includes(needed)

/** One "no" decides; otherwise any doubt means the notice must be read. */
export function combine(findings: Finding[]): Verdict {
  if (findings.some((finding) => finding.verdict === "no")) return "no"
  return findings.some((finding) => finding.verdict === "check") ? "check" : "fits"
}
