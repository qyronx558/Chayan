import { faqList } from "@/lib/seo/entities"
import type { FaqItem } from "@/lib/seo/types"
import { AGENT_BY_ID } from "../registry"
import { BudgetStop, llmJson } from "../llm"
import { ANSWER_SYSTEM, pageBlock } from "../prompts"
import { ZERO_USAGE } from "../types"
import { chunk, itemsById, share, str, type AgentPage, type AgentRunner, type Draft } from "./common"

/** Answer engine: TL;DR (direct answer first) and a fact-only FAQ for AI search and snippets. */

export function buildAnswerPrompt(pages: AgentPage[]): string {
  return `Write the quick answer and FAQ for these ${pages.length} pages.\n\n${pages.map((p) => pageBlock(p.doc, { bodyChars: 3500 })).join("\n\n")}`
}

const faqText = (f: FaqItem[]) => f.map((x) => `Q: ${x.q}\nA: ${x.a}`).join("\n")

export function answerDrafts(pages: AgentPage[], raw: unknown, usage = ZERO_USAGE, model?: string): Draft[] {
  const byId = itemsById(raw)
  return pages.map((p, i) => {
    const it = byId.get(p.doc.id)
    const currentFaq = faqList(p.overrides.faq)
    const base = {
      taskId: p.taskId,
      usage: share(usage, pages.length, i),
      model,
      before: {
        seo: { tldr: p.overrides.tldr, faq: currentFaq.length ? currentFaq : null },
        view: { tldr: p.doc.tldr || p.doc.summary || "", faq: faqText(currentFaq) },
      },
    }
    if (!it) return { ...base, change: {}, error: "The model returned nothing for this page" }
    const faq = Array.isArray(it.faq)
      ? it.faq
          .filter((f): f is FaqItem => !!f && typeof (f as FaqItem).q === "string" && typeof (f as FaqItem).a === "string")
          .map((f) => ({ q: str(f.q, 200), a: str(f.a, 500) }))
          .filter((f) => f.q && f.a)
          .slice(0, 6)
      : []
    const tldr = str(it.tldr, 600)
    // Keep a human-written part: only fill what is missing or weak.
    const change = {
      seo: {
        ...(!p.overrides.tldr || p.overrides.tldr.length < 80 ? { tldr } : {}),
        ...(currentFaq.length < 2 ? { faq } : {}),
      },
    }
    if (!Object.keys(change.seo).length) return { ...base, change, skip: "Quick answer and FAQ already present" }
    if (("tldr" in change.seo && !tldr) || ("faq" in change.seo && !faq.length)) return { ...base, change, error: "Incomplete draft" }
    return { ...base, change }
  })
}

export const runAnswer: AgentRunner = async (pages, ctx) => {
  const out: Draft[] = []
  for (const group of chunk(pages, AGENT_BY_ID.answer.batchSize)) {
    try {
      const r = await llmJson({ system: ANSWER_SYSTEM, prompt: buildAnswerPrompt(group), model: ctx.settings.draftModel, maxTokens: 900 * group.length + 200, groqFallback: ctx.settings.groqFallback, fetchFn: ctx.fetchFn }, ctx.budget)
      out.push(...answerDrafts(group, r.json, r.usage, r.model))
    } catch (e) {
      if (e instanceof BudgetStop) break
      const msg = e instanceof Error ? e.message : String(e)
      ctx.log(`answer: ${msg}`)
      out.push(...group.map((p) => ({ taskId: p.taskId, change: {}, before: { view: {} }, usage: ZERO_USAGE, error: msg })))
    }
  }
  return out
}
