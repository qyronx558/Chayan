import { titleTokens } from "./normalize"

export interface JobCandidate {
  id: string
  title: string
  advertisementNo: string | null
  department?: string
}

const STAGE_WORDS = new Set([
  "admit", "card", "hall", "ticket", "call", "result", "results", "merit", "list", "final", "provisional", "answer", "key", "syllabus",
  "corrigendum", "addendum", "extension", "extended", "last", "revised", "correction", "cancelled", "cancellation", "withdrawn", "selection", "exam", "examination",
])
const MIN_SHARED = 0.7
const MIN_LEAD = 0.15
const MIN_SHARED_WORDS = 3

const compact = (value: string | null) => (value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^(advertisement|advt)(no)?/, "")

const sameName = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b) && a?.trim().toLowerCase() === b?.trim().toLowerCase()

function subjectWords(title: string): string[] {
  return [...titleTokens(title)].filter((word) => !STAGE_WORDS.has(word))
}

/** Share of the shorter title's words that the other one has too. */
function sharedWords(a: string[], b: string[]): number {
  const common = a.filter((word) => b.includes(word)).length
  return common < MIN_SHARED_WORDS ? 0 : common / Math.min(a.length, b.length)
}

/**
 * The one job a later notice belongs to, or null when that is not certain.
 * Many boards use the same short numbers ("10/2026"), so a number only counts within one department.
 */
export function matchJob(notice: { title: string; advertisementNo: string | null; department?: string | null }, candidates: JobCandidate[]): string | null {
  const number = compact(notice.advertisementNo)
  const words = subjectWords(notice.title)
  const sameNumber = number.length >= 3 ? candidates.filter((job) => compact(job.advertisementNo) === number && sameName(job.department, notice.department)) : []
  if (sameNumber.length === 1) return sameNumber[0].id
  const pool = sameNumber.length ? sameNumber : candidates
  const ranked = pool.map((job) => ({ id: job.id, score: sharedWords(words, subjectWords(job.title)) })).sort((a, b) => b.score - a.score)
  const [best, next] = ranked
  if (!best || best.score < MIN_SHARED) return null
  return best.score - (next?.score ?? 0) >= MIN_LEAD ? best.id : null
}
