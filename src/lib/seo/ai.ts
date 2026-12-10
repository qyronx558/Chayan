import { GEMINI_DEFAULT_MODEL, parseJsonReply } from "@/lib/ingest/extract"
import { normForMatch } from "@/lib/ingest/grounding"
import { DESCRIPTION_MAX, TITLE_MAX } from "./templates"
import type { FaqItem, SeoDoc } from "./types"
import { cred } from "./credentials"
import { UserFacingError } from "@/lib/user-facing-error"

/**
 * Gemini helpers for the SEO panel (REST, same key and model setting as the content bot).
 * Nothing here publishes: suggestions go back to a super admin who approves them.
 */

const TIMEOUT_MS = 45_000

export function geminiConfigured(): boolean {
  return !!cred("GEMINI_API_KEY")
}

export function seoModel(): string {
  return process.env.SEO_GEMINI_MODEL || process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL
}

interface GeminiCall {
  system: string
  prompt: string
  json?: boolean
  /** Google Search grounding (AI visibility checks). */
  search?: boolean
  model?: string
  maxTokens?: number
}

export interface GeminiReply {
  text: string
  sources: { uri: string; title?: string }[]
  /** Token usage reported by Gemini (cost tracking). */
  usage: { tokensIn: number; tokensOut: number }
}

export async function callGemini(c: GeminiCall, fetchFn: typeof fetch = fetch): Promise<GeminiReply> {
  const key = cred("GEMINI_API_KEY")
  if (!key) throw new UserFacingError("GEMINI_API_KEY is not set", 503)
  const model = c.model ?? seoModel()
  const res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: c.system }] },
      contents: [{ role: "user", parts: [{ text: c.prompt }] }],
      ...(c.search ? { tools: [{ google_search: {} }] } : {}),
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: c.maxTokens ?? 2048,
        // JSON mode cannot be combined with the search tool.
        ...(c.json && !c.search ? { responseMimeType: "application/json" } : {}),
      },
    }),
  })
  if (res.status === 429) throw new UserFacingError("Gemini rate limit reached - try again in a minute", 429)
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const json = (await res.json()) as {
    candidates?: {
      content?: { parts?: { text?: string }[] }
      groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] }
    }[]
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
  }
  const cand = json.candidates?.[0]
  const text = cand?.content?.parts?.map((p) => p.text ?? "").join("") ?? ""
  const sources = (cand?.groundingMetadata?.groundingChunks ?? [])
    .map((g) => ({ uri: g.web?.uri ?? "", title: g.web?.title }))
    .filter((s) => s.uri)
  const usage = { tokensIn: json.usageMetadata?.promptTokenCount ?? 0, tokensOut: (json.usageMetadata?.candidatesTokenCount ?? 0) + (json.usageMetadata?.thoughtsTokenCount ?? 0) }
  return { text, sources, usage }
}

export interface SeoSuggestion {
  metaTitle: string
  metaDescription: string
  focusKeyword: string
  tldr: string
  faq: FaqItem[]
  /** Facts in the suggestion that could not be found in the page (shown as a warning). */
  ungrounded: string[]
}

const REWRITE_SYSTEM = `You are an SEO and answer-engine (GEO) editor for ChayanJobs, an Indian government and private jobs website.
Write ONLY from the page facts you are given. Never invent dates, numbers, fees, vacancies or eligibility.
Return JSON: {"metaTitle": string (<= ${TITLE_MAX} chars, exam/organisation + year + intent), "metaDescription": string (120-${DESCRIPTION_MAX} chars, include a call to action),
"focusKeyword": string (what candidates actually search), "tldr": string (2-3 sentences, direct answer first: what, who, key date),
"faq": [{"q": string, "a": string}] (3-5 questions candidates ask, answers <= 2 sentences, facts only from the page)}.`

/** Numbers / dates the model wrote that do not appear in the source text: likely hallucinations. */
export function ungroundedFacts(output: string, source: string): string[] {
  const src = normForMatch(source)
  const tokens = output.match(/\b\d[\d,./-]*\d\b|\b\d\b/g) ?? []
  return [...new Set(tokens.filter((t) => t.length > 1 && !src.includes(normForMatch(t))))].slice(0, 10)
}

export async function suggestSeo(doc: SeoDoc, fetchFn: typeof fetch = fetch): Promise<SeoSuggestion> {
  const source = [
    `Type: ${doc.vars.type}`,
    `Title: ${doc.title}`,
    doc.vars.organization ? `Organisation: ${doc.vars.organization}` : "",
    doc.vars.state ? `Location: ${doc.vars.state}` : "",
    doc.vars.vacancies ? `Vacancies: ${doc.vars.vacancies}` : "",
    doc.vars.lastDate ? `Last date / key date: ${doc.vars.lastDate}` : "",
    `Content:\n${doc.body.slice(0, 6000)}`,
  ]
    .filter(Boolean)
    .join("\n")
  const reply = await callGemini({ system: REWRITE_SYSTEM, prompt: source, json: true }, fetchFn)
  const raw = parseJsonReply(reply.text) as Partial<SeoSuggestion>
  const faq = Array.isArray(raw.faq)
    ? raw.faq
        .filter((f): f is FaqItem => !!f && typeof f.q === "string" && typeof f.a === "string")
        .slice(0, 6)
        .map((f) => ({ q: f.q.trim().slice(0, 200), a: f.a.trim().slice(0, 600) }))
    : []
  const out = {
    metaTitle: String(raw.metaTitle ?? "").trim().slice(0, 120),
    metaDescription: String(raw.metaDescription ?? "").trim().slice(0, 300),
    focusKeyword: String(raw.focusKeyword ?? "").trim().slice(0, 120),
    tldr: String(raw.tldr ?? "").trim().slice(0, 800),
    faq,
  }
  const written = [out.metaTitle, out.metaDescription, out.tldr, ...faq.map((f) => f.a)].join(" ")
  return { ...out, ungrounded: ungroundedFacts(written, source) }
}
