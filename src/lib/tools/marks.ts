import { NOTICES } from "@/lib/tools/notices"
import type { RuleSource } from "@/lib/tools/source"

export interface PaperPart {
  name: string
  questions: number
  marks: number
  /** Must be passed, but does not count towards the total. */
  isQualifying?: boolean
}

export interface Paper {
  id: string
  exam: string
  name: string
  parts: PaperPart[]
  /** Marks lost for a wrong answer, or the share of that question's marks. */
  penalty: { marks: number } | { share: number }
  source: RuleSource
}

const part = (name: string, questions: number, marks: number): PaperPart => ({ name, questions, marks })
const equalParts = (questions: number, marks: number) => ["Reasoning", "General Awareness", "Quantitative Aptitude", "English"].map((name) => part(name, questions, marks))
const QUARTER = { share: 0.25 }

/** Question counts, marks and penalties as printed in each notice. UPSC is left out: its notice gives no number of questions. */
export const PAPERS: Paper[] = [
  { id: "cgl-1", exam: "SSC CGL", name: "Tier I", parts: equalParts(25, 50), penalty: { marks: 0.5 }, source: NOTICES.cgl },
  { id: "cgl-2", exam: "SSC CGL", name: "Tier II, Paper I", parts: [part("Mathematics", 30, 90), part("Reasoning", 30, 90), part("English", 45, 135), part("General Awareness", 25, 75), { ...part("Computer Knowledge", 20, 60), isQualifying: true }], penalty: { marks: 1 }, source: NOTICES.cgl },
  { id: "cgl-2-other", exam: "SSC CGL", name: "Tier II, Paper II or III", parts: [part("Whole paper", 100, 200)], penalty: { marks: 0.5 }, source: NOTICES.cgl },
  { id: "chsl-1", exam: "SSC CHSL", name: "Tier I", parts: equalParts(25, 50), penalty: { marks: 0.5 }, source: NOTICES.chsl },
  { id: "chsl-2", exam: "SSC CHSL", name: "Tier II", parts: [part("Mathematics", 30, 90), part("Reasoning", 30, 90), part("English", 40, 120), part("General Awareness", 20, 60), { ...part("Computer Knowledge", 15, 45), isQualifying: true }], penalty: { marks: 1 }, source: NOTICES.chsl },
  { id: "steno", exam: "SSC Stenographer", name: "Computer test", parts: [part("Reasoning", 50, 50), part("General Awareness", 50, 50), part("English", 100, 100)], penalty: { marks: 0.25 }, source: NOTICES.steno },
  { id: "si-1", exam: "SSC Sub-Inspector", name: "Paper I", parts: equalParts(25, 25), penalty: { marks: 0.25 }, source: NOTICES.policeSi },
  { id: "si-2", exam: "SSC Sub-Inspector", name: "Paper II", parts: [part("Reasoning", 20, 40), part("General Awareness", 20, 40), part("Quantitative Aptitude", 20, 40), part("English", 100, 200)], penalty: { marks: 0.5 }, source: NOTICES.policeSi },
  { id: "po-pre", exam: "IBPS PO", name: "Preliminary", parts: [part("English", 30, 30), part("Quantitative Aptitude", 35, 30), part("Reasoning", 35, 40)], penalty: QUARTER, source: NOTICES.ibpsPo },
  { id: "po-main", exam: "IBPS PO", name: "Main, objective tests", parts: [part("Reasoning", 40, 60), part("General and Banking Awareness", 50, 60), part("English", 40, 20), part("Data Analysis", 40, 60)], penalty: QUARTER, source: NOTICES.ibpsPo },
  { id: "csa-pre", exam: "IBPS Clerk", name: "Preliminary", parts: [part("English", 30, 30), part("Numerical Ability", 35, 35), part("Reasoning", 35, 35)], penalty: QUARTER, source: NOTICES.ibpsCsa },
  { id: "csa-main", exam: "IBPS Clerk", name: "Main", parts: [part("General and Financial Awareness", 40, 50), part("English", 40, 40), part("Reasoning", 40, 60), part("Quantitative Aptitude", 40, 50)], penalty: QUARTER, source: NOTICES.ibpsCsa },
]

export interface Answers {
  right: number
  wrong: number
}

export interface PartScore {
  part: PaperPart
  answers: Answers
  earned: number
  lost: number
  score: number
  skipped: number
  isTooMany: boolean
}

const perQuestion = (part: PaperPart) => part.marks / part.questions

export const penaltyOf = (penalty: Paper["penalty"], part: PaperPart): number => ("marks" in penalty ? penalty.marks : perQuestion(part) * penalty.share)

export function scorePart(part: PaperPart, penalty: Paper["penalty"], answers: Answers): PartScore {
  const earned = answers.right * perQuestion(part)
  const lost = answers.wrong * penaltyOf(penalty, part)
  const skipped = part.questions - answers.right - answers.wrong
  return { part, answers, earned, lost, score: earned - lost, skipped, isTooMany: skipped < 0 }
}

export interface PaperScore {
  score: number
  maximum: number
  lost: number
  right: number
  wrong: number
  skipped: number
  /** Share of attempted questions that were right, or null when nothing was attempted. */
  accuracy: number | null
}

/** Adds the parts that count towards the total. */
export function totalScore(scores: PartScore[]): PaperScore {
  const counted = scores.filter(({ part }) => !part.isQualifying)
  const sum = (pick: (score: PartScore) => number) => counted.reduce((total, score) => total + pick(score), 0)
  const [right, wrong] = [sum((s) => s.answers.right), sum((s) => s.answers.wrong)]
  return {
    score: sum((s) => s.score),
    maximum: sum((s) => s.part.marks),
    lost: sum((s) => s.lost),
    right,
    wrong,
    skipped: sum((s) => s.skipped),
    accuracy: right + wrong > 0 ? right / (right + wrong) : null,
  }
}

/** At most two decimals, without trailing zeros. */
export const formatMarks = (marks: number): string => String(Math.round((marks + Number.EPSILON) * 100) / 100)
