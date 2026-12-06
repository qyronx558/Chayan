import type { SeoDoc } from "@/lib/seo/types"
import { AGENT_BY_ID, HTML_FIELDS } from "../registry"
import type { AgentId, ChangeSet, CheckResult, Risk } from "../types"
import { checkGrounding, checkNumbersPreserved } from "./grounding"
import { checkPolicy } from "./policy"
import { checkProtectedFields } from "./protected"
import { scoreChange } from "./score"
import { checkMeaningful } from "./similarity"

/**
 * All deterministic gates for one draft. The critic and the batch-level duplicate
 * check are added by the runner (they need the whole batch / an LLM call).
 */

export interface VerifyInput {
  agent: AgentId
  doc: SeoDoc
  change: ChangeSet
  /** Current values of the fields the change touches (body edits). */
  beforeContent?: Record<string, string | null>
  bannedExtra?: string[]
  maxKeywordDensity?: number
  now?: Date
}

export interface VerifyResult {
  checks: CheckResult[]
  passed: boolean
  seoBefore: number
  seoAfter: number
  aiBefore: number
  aiAfter: number
  /** The text a reviewer (human or critic) reads. */
  draftText: string
}

/** Everything the page says that the draft may draw facts from. */
export function sourceText(doc: SeoDoc, beforeContent?: Record<string, string | null>): string {
  const v = doc.vars
  return [doc.title, doc.body, doc.summary, v.organization, v.state, v.year, v.lastDate, v.vacancies, doc.officialLink, doc.metaTitle, doc.metaDescription, ...Object.values(beforeContent ?? {})]
    .filter(Boolean)
    .join("\n")
}

export function draftText(change: ChangeSet): string {
  const s = change.seo ?? {}
  const parts: string[] = []
  if (s.metaTitle) parts.push(`Title: ${s.metaTitle}`)
  if (s.metaDescription) parts.push(`Description: ${s.metaDescription}`)
  if (s.focusKeyword) parts.push(`Focus keyword: ${s.focusKeyword}`)
  if (s.tldr) parts.push(`Quick answer: ${s.tldr}`)
  if (s.faq?.length) parts.push(`FAQ:\n${s.faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n")}`)
  if (s.relatedLinks?.length) parts.push(`Related: ${s.relatedLinks.map((l) => l.title).join(" | ")}`)
  if (s.noindex !== undefined) parts.push(`noindex: ${s.noindex}`)
  for (const [k, v] of Object.entries(change.content ?? {})) parts.push(`${k}:\n${v}`)
  return parts.join("\n")
}

export function verifyDraft(input: VerifyInput): VerifyResult {
  const { agent, doc, change } = input
  const def = AGENT_BY_ID[agent]
  const checks: CheckResult[] = [checkProtectedFields(agent, doc.type, change)]

  // Grounding covers everything the model wrote (deterministic agents write only page data).
  if (def.usesLlm) {
    const written = draftText({ seo: { ...change.seo, relatedLinks: undefined, noindex: undefined }, content: change.content })
    checks.push(checkGrounding(written, sourceText(doc, input.beforeContent)))
  }

  const htmlFields = new Set<string>(HTML_FIELDS[doc.type] ?? [])
  const texts: { field: string; value: string; before?: string | null; html?: boolean }[] = []
  for (const f of ["metaTitle", "metaDescription", "focusKeyword", "tldr"] as const) {
    const v = change.seo?.[f]
    if (typeof v === "string") texts.push({ field: f, value: v })
  }
  for (const [field, value] of Object.entries(change.content ?? {})) {
    texts.push({ field, value, before: input.beforeContent?.[field] ?? "", html: htmlFields.has(field) })
    const before = input.beforeContent?.[field] ?? ""
    checks.push({ ...checkNumbersPreserved(before, value), id: `numbers:${field}` })
    checks.push({ ...checkMeaningful(before, value), id: `meaningful:${field}` })
  }
  if (texts.length || change.seo?.faq) {
    checks.push(
      ...checkPolicy({
        texts,
        faq: change.seo?.faq ?? null,
        focusKeyword: change.seo?.focusKeyword ?? doc.focusKeyword,
        officialLink: doc.officialLink,
        bannedExtra: input.bannedExtra,
        maxKeywordDensity: input.maxKeywordDensity,
      })
    )
  }

  const score = scoreChange(doc, change, def.scoreGate, input.now)
  checks.push(score.check)

  return {
    checks,
    passed: checks.every((c) => c.status !== "fail"),
    seoBefore: score.before.seoScore,
    seoAfter: score.after.seoScore,
    aiBefore: score.before.aiScore,
    aiAfter: score.after.aiScore,
    draftText: draftText(change),
  }
}

/** Risk shown in the inbox: body edits are always high; any warning makes it medium. */
export function riskOf(agent: AgentId, checks: CheckResult[]): Risk {
  if (agent === "body") return "high"
  if (agent === "freshness" || checks.some((c) => c.status === "warn")) return "medium"
  return "low"
}

export function allPassed(checks: CheckResult[]): boolean {
  return checks.every((c) => c.status !== "fail")
}
