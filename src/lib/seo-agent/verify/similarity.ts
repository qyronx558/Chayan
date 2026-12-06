import { copiedRatio } from "@/lib/ingest/quality"
import { changeRatio } from "../diff"
import type { CheckResult } from "../types"

/**
 * Gate 5: Google's "scaled content abuse" policy. Pages must not come out looking
 * stamped from one template, and an edit must actually add something.
 */

/** Near-duplicate drafts within one batch: returns, per index, the index it duplicates (or -1). */
export function nearDuplicates(texts: string[], threshold = 0.6): number[] {
  return texts.map((t, i) => {
    if (t.split(/\s+/).length < 12) return -1
    for (let j = 0; j < i; j++) if (copiedRatio(t, texts[j]) >= threshold) return j
    return -1
  })
}

export function checkUnique(dupOf: number, otherTitle?: string): CheckResult {
  return dupOf >= 0
    ? { id: "unique", label: "Not templated", status: "fail", detail: `Reads almost the same as the draft for "${otherTitle ?? "another page"}" (scaled content).` }
    : { id: "unique", label: "Not templated", status: "pass" }
}

/** The edit must change enough to matter (a shuffle of words is not an improvement). */
export function checkMeaningful(before: string, after: string, min = 0.08): CheckResult {
  if (!before.trim()) return { id: "meaningful", label: "Meaningful change", status: "pass", detail: "Fills an empty field." }
  const r = changeRatio(before, after)
  return r < min
    ? { id: "meaningful", label: "Meaningful change", status: "fail", detail: `Only ${(r * 100).toFixed(0)}% of words change.` }
    : { id: "meaningful", label: "Meaningful change", status: "pass", detail: `${(r * 100).toFixed(0)}% of words change.` }
}
