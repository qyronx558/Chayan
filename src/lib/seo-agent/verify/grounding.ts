import { normForMatch } from "@/lib/ingest/grounding"
import type { CheckResult } from "../types"

/**
 * Gate 2: every number, date, amount and acronym the draft states must already be
 * in the page. This is what stops a model from "improving" a page with a wrong
 * last date or fee.
 */

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december"

/** Numbers (incl. 1,200 / 12.5 / 2026-27 / 15/01/2026) as written. */
export function numberTokens(text: string): string[] {
  return (text.match(/\d[\d,./-]*\d|\d/g) ?? []).map((t) => t.replace(/[.,/-]+$/, ""))
}

/** Upper-case acronyms (SSC, UPSC, IBPS PO…), the names most often hallucinated. */
export function acronyms(text: string): string[] {
  return (text.match(/\b[A-Z][A-Z0-9&]{1,9}\b/g) ?? []).filter((a) => !/^(FAQ|TL|DR|PDF|HTML|AI|OK|FAQS|URL)$/.test(a))
}

const digitsOnly = (s: string) => s.replace(/\D/g, "")

/** Facts in `output` that cannot be found in `source`. */
export function ungrounded(output: string, source: string): string[] {
  const src = normForMatch(source)
  const srcDigits = new Set(numberTokens(source).map(digitsOnly))
  const missing = new Set<string>()
  for (const t of numberTokens(output)) {
    // Single digits are too common to judge ("3 steps"); everything longer must be present.
    if (digitsOnly(t).length < 2) continue
    const norm = normForMatch(t)
    if (src.includes(norm)) continue
    // 1,200 vs 1200, 15/01/2026 vs 15-01-2026: compare digits only.
    if (srcDigits.has(digitsOnly(t))) continue
    missing.add(t)
  }
  for (const a of acronyms(output)) if (!src.includes(a.toLowerCase())) missing.add(a)
  // A month name with a day next to it is a date claim: the pair must be in the page.
  for (const m of output.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})\\b`, "gi"))) {
    const day = m[1]
    const month = m[2].toLowerCase().slice(0, 3)
    if (!new RegExp(`\\b0?${day}(?:st|nd|rd|th)?\\s+${month}`, "i").test(source) && !new RegExp(`${month}\\w*\\s+0?${day}\\b`, "i").test(source)) missing.add(m[0])
  }
  return [...missing].slice(0, 12)
}

export function checkGrounding(output: string, source: string): CheckResult {
  const miss = ungrounded(output, source)
  return miss.length
    ? { id: "grounding", label: "Facts match the page", status: "fail", detail: `Not found in the page: ${miss.join(", ")}` }
    : { id: "grounding", label: "Facts match the page", status: "pass", detail: "Every number, date and name is in the page." }
}

/** Body edits: the numbers after must be a subset of the numbers before (nothing new, nothing altered). */
export function checkNumbersPreserved(before: string, after: string): CheckResult {
  const was = new Set(numberTokens(before).map(digitsOnly))
  const now = new Set(numberTokens(after).map(digitsOnly))
  const added = [...now].filter((n) => n.length > 1 && !was.has(n))
  const dropped = [...was].filter((n) => n.length > 1 && !now.has(n))
  if (added.length) return { id: "numbers", label: "Numbers unchanged", status: "fail", detail: `New numbers: ${added.slice(0, 8).join(", ")}` }
  if (dropped.length) return { id: "numbers", label: "Numbers unchanged", status: "fail", detail: `Numbers removed: ${dropped.slice(0, 8).join(", ")}` }
  return { id: "numbers", label: "Numbers unchanged", status: "pass", detail: "Every number in the original is still there, and none were added." }
}
