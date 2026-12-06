import type { SeoDoc } from "@/lib/seo/types"
import type { Budget } from "../budget"
import { llmJson } from "../llm"
import { CRITIC_SYSTEM, pageBlock } from "../prompts"
import type { CheckResult, CriticVerdict, Usage } from "../types"

/**
 * Gate 6: a second Gemini pass with a reviewer prompt. It can only reject: a pass
 * here never outweighs a failed deterministic check. Drafts are reviewed in batches
 * to keep the cost per page low.
 */

export interface CriticItem {
  id: string
  doc: SeoDoc
  /** The draft as the reader will see it. */
  draft: string
}

export function parseCritic(raw: unknown): Map<string, CriticVerdict> {
  const out = new Map<string, CriticVerdict>()
  const items = (raw as { items?: unknown[] })?.items
  if (!Array.isArray(items)) return out
  for (const it of items) {
    const r = it as { id?: unknown; pass?: unknown; scores?: Record<string, unknown>; reasons?: unknown }
    if (typeof r.id !== "string") continue
    const n = (k: string) => Math.max(0, Math.min(10, Number(r.scores?.[k] ?? 0) || 0))
    const scores = { accuracy: n("accuracy"), helpfulness: n("helpfulness"), policy: n("policy"), natural: n("natural") }
    // Recompute pass from the scores: the model's own boolean is not trusted alone.
    const pass = r.pass === true && scores.accuracy >= 9 && scores.policy >= 8 && scores.helpfulness >= 6 && scores.natural >= 6
    out.set(r.id, { pass, scores, reasons: Array.isArray(r.reasons) ? r.reasons.filter((x): x is string => typeof x === "string").slice(0, 5) : [] })
  }
  return out
}

export async function runCritic(items: CriticItem[], budget: Budget, opts: { model?: string | null; groqFallback?: boolean; fetchFn?: typeof fetch } = {}): Promise<{ verdicts: Map<string, CriticVerdict>; usage: Usage }> {
  const verdicts = new Map<string, CriticVerdict>()
  const usage: Usage = { tokensIn: 0, tokensOut: 0, calls: 0 }
  for (let i = 0; i < items.length; i += 4) {
    const chunk = items.slice(i, i + 4)
    const prompt = chunk.map((c) => `${pageBlock(c.doc, { bodyChars: 3000 })}\n<draft id="${c.id}">\n${c.draft.slice(0, 6000)}\n</draft>`).join("\n\n")
    const before = { ...budget.usage }
    const r = await llmJson({ system: CRITIC_SYSTEM, prompt, model: opts.model, maxTokens: 1500, temperature: 0, groqFallback: opts.groqFallback, fetchFn: opts.fetchFn }, budget)
    usage.tokensIn += budget.usage.tokensIn - before.tokensIn
    usage.tokensOut += budget.usage.tokensOut - before.tokensOut
    usage.calls += budget.usage.calls - before.calls
    for (const [k, v] of parseCritic(r.json)) verdicts.set(k, v)
  }
  return { verdicts, usage }
}

export function criticCheck(v: CriticVerdict | undefined): CheckResult {
  if (!v) return { id: "critic", label: "AI reviewer", status: "fail", detail: "The reviewer returned no verdict for this draft." }
  const s = v.scores
  const detail = `accuracy ${s.accuracy}/10 · helpful ${s.helpfulness}/10 · policy ${s.policy}/10 · natural ${s.natural}/10${v.reasons.length ? ` · ${v.reasons.join("; ")}` : ""}`
  return { id: "critic", label: "AI reviewer", status: v.pass ? "pass" : "fail", detail }
}
