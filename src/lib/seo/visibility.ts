import { prisma } from "@/lib/prisma"
import { callGemini, geminiConfigured } from "./ai"
import { siteBase } from "./indexnow"
import { getSeoSettings } from "./settings"
import { cred } from "./credentials"

/**
 * AI visibility tracker: asks answer engines the questions candidates ask and
 * records whether this site is among the cited sources (and who else is).
 * Engines are used only when their key is set: GEMINI_API_KEY (Google Search
 * grounding), PERPLEXITY_API_KEY (sonar), OPENAI_API_KEY (Responses + web search).
 */

export interface EngineAnswer {
  answer: string
  /** Cited source domains, in citation order. */
  domains: string[]
  urls: string[]
}

type Engine = { id: string; label: string; enabled: () => boolean; ask: (q: string, f: typeof fetch) => Promise<EngineAnswer> }

export function domainOf(s: string): string | null {
  const t = s.trim().toLowerCase()
  if (!t) return null
  try {
    const host = new URL(t.includes("://") ? t : `https://${t}`).host
    return host.replace(/^www\./, "") || null
  } catch {
    return null
  }
}

const PROMPT_SUFFIX = " Answer briefly for a job seeker in India and cite your sources."

const ENGINES: Engine[] = [
  {
    id: "gemini",
    label: "Google Gemini (Search grounding)",
    enabled: geminiConfigured,
    async ask(q, f) {
      const r = await callGemini({ system: "You answer questions using Google Search results.", prompt: q + PROMPT_SUFFIX, search: true, maxTokens: 800 }, f)
      // Grounding URIs are Google redirect links; the chunk title carries the source domain.
      const domains = r.sources.map((s) => domainOf(s.title ?? "") ?? domainOf(s.uri)).filter((d): d is string => !!d)
      return { answer: r.text, domains, urls: r.sources.map((s) => s.uri) }
    },
  },
  {
    id: "perplexity",
    label: "Perplexity",
    enabled: () => !!cred("PERPLEXITY_API_KEY"),
    async ask(q, f) {
      const res = await f("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        headers: { authorization: `Bearer ${cred("PERPLEXITY_API_KEY")}`, "content-type": "application/json" },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({ model: process.env.PERPLEXITY_MODEL || "sonar", messages: [{ role: "user", content: q + PROMPT_SUFFIX }], max_tokens: 600 }),
      })
      if (!res.ok) throw new Error(`Perplexity HTTP ${res.status}`)
      const json = (await res.json()) as { choices?: { message?: { content?: string } }[]; citations?: string[]; search_results?: { url?: string }[] }
      const urls = json.citations ?? (json.search_results ?? []).map((s) => s.url ?? "").filter(Boolean)
      return { answer: json.choices?.[0]?.message?.content ?? "", urls, domains: urls.map(domainOf).filter((d): d is string => !!d) }
    },
  },
  {
    id: "openai",
    label: "ChatGPT search (OpenAI)",
    enabled: () => !!cred("OPENAI_API_KEY") && process.env.SEO_VISIBILITY_OPENAI !== "false",
    async ask(q, f) {
      const res = await f("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { authorization: `Bearer ${cred("OPENAI_API_KEY")}`, "content-type": "application/json" },
        signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({ model: process.env.SEO_OPENAI_MODEL || "gpt-4.1-mini", tools: [{ type: "web_search" }], input: q + PROMPT_SUFFIX }),
      })
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`)
      const json = (await res.json()) as { output?: { type?: string; content?: { type?: string; text?: string; annotations?: { type?: string; url?: string }[] }[] }[] }
      const parts = (json.output ?? []).filter((o) => o.type === "message").flatMap((o) => o.content ?? [])
      const urls = parts.flatMap((p) => (p.annotations ?? []).filter((a) => a.type === "url_citation" && a.url).map((a) => a.url!))
      return { answer: parts.map((p) => p.text ?? "").join("\n"), urls, domains: urls.map(domainOf).filter((d): d is string => !!d) }
    },
  },
]

export function availableEngines() {
  return ENGINES.map((e) => ({ id: e.id, label: e.label, enabled: e.enabled() }))
}

/** Where (1-based) our domain appears among the distinct cited domains, or null. */
export function citationPosition(domains: string[], ours: string): number | null {
  const distinct = [...new Set(domains)]
  const i = distinct.findIndex((d) => d === ours || d.endsWith(`.${ours}`))
  return i < 0 ? null : i + 1
}

export interface VisibilityRunResult {
  checked: number
  cited: number
  errors: number
  engines: string[]
  skipped?: string
}

/** Checks the keywords that were checked longest ago. Network first, one write burst at the end. */
export async function runVisibilityChecks(opts: { keywords?: string[]; perRun?: number; force?: boolean } = {}, fetchFn: typeof fetch = fetch): Promise<VisibilityRunResult> {
  const settings = await getSeoSettings()
  if (!opts.force && !settings.visibilityEnabled) return { checked: 0, cited: 0, errors: 0, engines: [], skipped: "AI visibility tracking is off" }
  const engines = ENGINES.filter((e) => e.enabled())
  if (!engines.length) return { checked: 0, cited: 0, errors: 0, engines: [], skipped: "No AI engine key configured (GEMINI_API_KEY, PERPLEXITY_API_KEY or OPENAI_API_KEY)" }
  const ours = domainOf(siteBase()) ?? ""
  const keywords =
    opts.keywords ??
    (
      await prisma.seoKeyword.findMany({
        orderBy: [{ lastCheckedAt: { sort: "asc", nulls: "first" } }],
        take: opts.perRun ?? settings.visibilityPerRun,
        select: { keyword: true },
      })
    ).map((k) => k.keyword)
  if (!keywords.length) return { checked: 0, cited: 0, errors: 0, engines: engines.map((e) => e.id), skipped: "Add keywords to track first" }

  const rows: { keyword: string; engine: string; cited: boolean; position: number | null; citedUrl: string | null; sources: string[]; answer: string | null; error: string | null }[] = []
  for (const keyword of keywords) {
    for (const engine of engines) {
      try {
        const r = await engine.ask(keyword, fetchFn)
        const position = citationPosition(r.domains, ours)
        const idx = r.domains.findIndex((d) => d === ours || d.endsWith(`.${ours}`))
        rows.push({
          keyword,
          engine: engine.id,
          cited: position !== null,
          position,
          citedUrl: idx >= 0 ? (r.urls[idx] ?? null) : null,
          sources: [...new Set(r.domains)].slice(0, 15),
          answer: r.answer.slice(0, 1500),
          error: null,
        })
      } catch (e) {
        rows.push({ keyword, engine: engine.id, cited: false, position: null, citedUrl: null, sources: [], answer: null, error: (e instanceof Error ? e.message : String(e)).slice(0, 300) })
      }
    }
  }

  await prisma.aiVisibilityCheck.createMany({ data: rows })
  const now = new Date()
  const since = new Date(Date.now() - 30 * 86_400_000)
  const recent = await prisma.aiVisibilityCheck.groupBy({
    by: ["keyword", "cited"],
    where: { keyword: { in: keywords }, createdAt: { gte: since }, error: null },
    _count: { _all: true },
  })
  for (const keyword of keywords) {
    const mine = recent.filter((r) => r.keyword === keyword)
    const total = mine.reduce((s, r) => s + r._count._all, 0)
    const cited = mine.filter((r) => r.cited).reduce((s, r) => s + r._count._all, 0)
    await prisma.seoKeyword.updateMany({ where: { keyword }, data: { lastCheckedAt: now, aiCitedRate: total ? cited / total : null } })
  }
  // Keep the table small: 120 days of history.
  await prisma.aiVisibilityCheck.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 120 * 86_400_000) } } })
  return { checked: rows.length, cited: rows.filter((r) => r.cited).length, errors: rows.filter((r) => r.error).length, engines: engines.map((e) => e.id) }
}

/** Share of voice: how often each domain is cited across recent checks (competitor view). */
export async function shareOfVoice(days = 30, competitors: string[] = []) {
  const since = new Date(Date.now() - days * 86_400_000)
  const checks = await prisma.aiVisibilityCheck.findMany({ where: { createdAt: { gte: since }, error: null }, select: { sources: true, engine: true, cited: true } })
  const ours = domainOf(siteBase()) ?? ""
  const counts = new Map<string, number>()
  for (const c of checks) for (const d of new Set(c.sources)) counts.set(d, (counts.get(d) ?? 0) + 1)
  const total = checks.length || 1
  const rows = [...counts.entries()]
    .map(([domain, n]) => ({ domain, citations: n, share: n / total, ours: domain === ours, competitor: competitors.some((c) => domain === c || domain.endsWith(`.${c}`)) }))
    .sort((a, b) => b.citations - a.citations)
  const byEngine = new Map<string, { checks: number; cited: number }>()
  for (const c of checks) {
    const e = byEngine.get(c.engine) ?? { checks: 0, cited: 0 }
    e.checks++
    if (c.cited) e.cited++
    byEngine.set(c.engine, e)
  }
  return {
    checks: checks.length,
    ourShare: checks.length ? checks.filter((c) => c.cited).length / checks.length : 0,
    domains: rows.slice(0, 25),
    competitors: rows.filter((r) => r.competitor),
    byEngine: [...byEngine.entries()].map(([engine, v]) => ({ engine, ...v, rate: v.checks ? v.cited / v.checks : 0 })),
  }
}
