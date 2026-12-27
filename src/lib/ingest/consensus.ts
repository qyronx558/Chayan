import { z } from "zod"
import type { LlmExtraction } from "./schema"

/** Facts where a mistake harms a candidate, so two independent readings must agree. */
const CRITICAL_FIELDS = ["kind", "noticeType", "lastDate", "totalVacancies", "startDate", "examDate", "applyMode"] as const
export type CriticalField = (typeof CRITICAL_FIELDS)[number]
/** Without these the post would be wrong as a whole; the others may be left out. */
const REQUIRED_FIELDS: CriticalField[] = ["kind", "noticeType", "lastDate", "totalVacancies"]

export type CriticalFacts = Pick<LlmExtraction, CriticalField>

export interface Disagreement {
  field: CriticalField
  first: string | number | null
  second: string | number | null
}

export const rulingSchema = z.object({
  rulings: z.array(
    z.object({
      field: z.enum(CRITICAL_FIELDS),
      answer: z.enum(["first", "second", "neither", "unclear"]),
      quote: z.string().max(400).nullable(),
    }),
  ),
})
export type Ruling = z.infer<typeof rulingSchema>["rulings"][number]

export function findDisagreements(first: CriticalFacts, second: CriticalFacts): Disagreement[] {
  return CRITICAL_FIELDS.filter((field) => first[field] !== second[field]).map((field) => ({ field, first: first[field], second: second[field] }))
}

export type Settlement = { agreed: true; extraction: LlmExtraction } | { agreed: false; unclear: CriticalField[] }

/** Applies the referee's rulings; an unclear required fact fails the whole notice. */
export function settle(extraction: LlmExtraction, disagreements: Disagreement[], rulings: Ruling[]): Settlement {
  const settled: Record<string, unknown> = { ...extraction }
  const unclear: CriticalField[] = []
  for (const { field, second } of disagreements) {
    const answer = rulings.find((ruling) => ruling.field === field)?.answer ?? "unclear"
    if (answer === "first") continue
    if (answer === "second") settled[field] = second
    else if (REQUIRED_FIELDS.includes(field)) unclear.push(field)
    else settled[field] = null
  }
  return unclear.length ? { agreed: false, unclear } : { agreed: true, extraction: settled as LlmExtraction }
}
