import { AGENT_BY_ID } from "../registry"
import { BudgetStop, llmJson } from "../llm"
import { META_SYSTEM, pageBlock } from "../prompts"
import { ZERO_USAGE } from "../types"
import { chunk, itemsById, share, str, type AgentPage, type AgentRunner, type Draft } from "./common"

/** Meta writer: titles, descriptions and focus keywords, several pages per Gemini call. */

export function buildMetaPrompt(pages: AgentPage[]): string {
  return `Write metadata for these ${pages.length} pages.\n\n${pages.map((p) => pageBlock(p.doc, { bodyChars: 1800, withMeta: true })).join("\n\n")}`
}

export function metaDrafts(pages: AgentPage[], raw: unknown, usage = ZERO_USAGE, model?: string): Draft[] {
  const byId = itemsById(raw)
  return pages.map((p, i) => {
    const it = byId.get(p.doc.id)
    const base = {
      taskId: p.taskId,
      usage: share(usage, pages.length, i),
      model,
      before: {
        seo: { metaTitle: p.overrides.metaTitle, metaDescription: p.overrides.metaDescription, focusKeyword: p.overrides.focusKeyword },
        view: { metaTitle: p.doc.metaTitle, metaDescription: p.doc.metaDescription, focusKeyword: p.doc.focusKeyword ?? "" },
      },
    }
    if (!it) return { ...base, change: {}, error: "The model returned nothing for this page" }
    const change = { seo: { metaTitle: str(it.metaTitle, 120), metaDescription: str(it.metaDescription, 300), focusKeyword: str(it.focusKeyword, 80) } }
    if (!change.seo.metaTitle || !change.seo.metaDescription) return { ...base, change, error: "Incomplete draft" }
    if (change.seo.metaTitle === p.doc.metaTitle && change.seo.metaDescription === p.doc.metaDescription) return { ...base, change, skip: "Already optimal" }
    return { ...base, change }
  })
}

export const runMeta: AgentRunner = async (pages, ctx) => {
  const out: Draft[] = []
  for (const group of chunk(pages, AGENT_BY_ID.meta.batchSize)) {
    try {
      const r = await llmJson({ system: META_SYSTEM, prompt: buildMetaPrompt(group), model: ctx.settings.draftModel, maxTokens: 300 * group.length + 200, groqFallback: ctx.settings.groqFallback, fetchFn: ctx.fetchFn }, ctx.budget)
      out.push(...metaDrafts(group, r.json, r.usage, r.model))
    } catch (e) {
      if (e instanceof BudgetStop) break
      const msg = e instanceof Error ? e.message : String(e)
      ctx.log(`meta: ${msg}`)
      out.push(...group.map((p) => ({ taskId: p.taskId, change: {}, before: { view: {} }, usage: ZERO_USAGE, error: msg })))
    }
  }
  return out
}
