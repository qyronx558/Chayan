import { prisma } from "@/lib/prisma"
import { MODEL } from "@/lib/seo/entities"
import type { SeoEntityType } from "@/lib/seo/types"
import { BODY_FIELDS, HTML_FIELDS } from "../registry"
import { BudgetStop, llmJson } from "../llm"
import { BODY_SYSTEM, pageBlock } from "../prompts"
import { ZERO_USAGE } from "../types"
import { str, type AgentPage, type AgentRunner, type Draft } from "./common"

/**
 * Body editor: one page per call, section-level edits only (direct answer first,
 * headings, lists). Never on autopilot; every draft waits for a super admin.
 */

/** Current body-text values for many pages, one query per type. */
export async function loadBodyContent(pages: { entityType: SeoEntityType; entityId: string }[]): Promise<Map<string, Record<string, string | null>>> {
  const out = new Map<string, Record<string, string | null>>()
  const byType = new Map<SeoEntityType, string[]>()
  for (const p of pages) byType.set(p.entityType, [...(byType.get(p.entityType) ?? []), p.entityId])
  for (const [type, ids] of byType) {
    const fields = BODY_FIELDS[type]
    const model = prisma[MODEL[type]] as unknown as { findMany: (a: unknown) => Promise<Record<string, string | null>[]> }
    const rows = await model.findMany({ where: { id: { in: ids } }, select: { id: true, ...Object.fromEntries(fields.map((f) => [f, true])) } })
    for (const r of rows) out.set(r.id as string, Object.fromEntries(fields.map((f) => [f, r[f] ?? null])))
  }
  return out
}

/** Long fields are sent whole; the model is limited to what we can verify. */
const MAX_FIELD_CHARS = 14_000

export function buildBodyPrompt(p: AgentPage): string | null {
  const fields = BODY_FIELDS[p.entityType].filter((f) => (p.content?.[f] ?? "").length <= MAX_FIELD_CHARS)
  if (!fields.length) return null
  const html = new Set<string>(HTML_FIELDS[p.entityType] ?? [])
  return `${pageBlock(p.doc, { bodyChars: 1500 })}

Edit these fields (return each one in "fields"):
${fields.map((f) => `<field name="${f}" format="${html.has(f) ? "html" : "text"}">\n${p.content?.[f] ?? ""}\n</field>`).join("\n")}`
}

export const runBody: AgentRunner = async (pages, ctx) => {
  const out: Draft[] = []
  for (const p of pages) {
    const before = { content: Object.fromEntries(Object.entries(p.content ?? {}).map(([k, v]) => [k, v ?? ""])), view: Object.fromEntries(Object.entries(p.content ?? {}).map(([k, v]) => [k, v ?? ""])) }
    const prompt = buildBodyPrompt(p)
    if (!prompt) {
      out.push({ taskId: p.taskId, change: {}, before, usage: ZERO_USAGE, skip: "Text is too long to edit safely" })
      continue
    }
    try {
      const r = await llmJson({ system: BODY_SYSTEM, prompt, model: ctx.settings.draftModel, maxTokens: 8192, temperature: 0.2, groqFallback: ctx.settings.groqFallback, fetchFn: ctx.fetchFn }, ctx.budget)
      const fields = (r.json as { fields?: Record<string, unknown> })?.fields ?? {}
      const allowed = new Set<string>(BODY_FIELDS[p.entityType])
      const html = new Set<string>(HTML_FIELDS[p.entityType] ?? [])
      const content: Record<string, string> = {}
      for (const [k, v] of Object.entries(fields)) {
        // Unknown keys are kept so the protected-field check can reject them visibly.
        if (typeof v !== "string" || !v.trim()) continue
        content[k] = allowed.has(k) && !html.has(k) ? str(v, MAX_FIELD_CHARS) : v.trim().slice(0, MAX_FIELD_CHARS * 1.5)
      }
      // HTML stays as written: the markup check fails it if anything outside the safe list is in it.
      const changed = Object.fromEntries(Object.entries(content).filter(([k, v]) => v !== (p.content?.[k] ?? "")))
      if (!Object.keys(changed).length) out.push({ taskId: p.taskId, change: {}, before, usage: r.usage, model: r.model, skip: "No improvement found" })
      else out.push({ taskId: p.taskId, change: { content: changed }, before, usage: r.usage, model: r.model })
    } catch (e) {
      if (e instanceof BudgetStop) break
      const msg = e instanceof Error ? e.message : String(e)
      ctx.log(`body: ${msg}`)
      out.push({ taskId: p.taskId, change: {}, before, usage: ZERO_USAGE, error: msg })
    }
  }
  return out
}
