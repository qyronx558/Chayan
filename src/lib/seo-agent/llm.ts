import { GEMINI_DEFAULT_MODEL, parseJsonReply, RateLimitError } from "@/lib/ingest/extract"
import { cred } from "@/lib/seo/credentials"
import { estimateTokens, type Budget } from "./budget"
import type { Usage } from "./types"

/**
 * JSON-mode LLM calls for the autopilot: Gemini (the site's key and model), with an
 * optional Groq fallback a super admin can switch on. Every call goes through the
 * Budget first and reports its real token usage back.
 */

export interface LlmOptions {
  system: string
  prompt: string
  model?: string | null
  maxTokens?: number
  temperature?: number
  groqFallback?: boolean
  fetchFn?: typeof fetch
  timeoutMs?: number
}

export interface LlmReply {
  json: unknown
  usage: Usage
  model: string
  provider: "gemini" | "groq"
}

export class BudgetStop extends Error {}

export function agentModel(override?: string | null): string {
  return override?.trim() || process.env.SEO_GEMINI_MODEL || process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL
}

export function llmConfigured(): boolean {
  return !!cred("GEMINI_API_KEY")
}

async function gemini(o: LlmOptions, fetchFn: typeof fetch): Promise<LlmReply> {
  const key = cred("GEMINI_API_KEY")
  if (!key) throw new Error("GEMINI_API_KEY is not set (Admin → SEO → Settings → Connections)")
  const model = agentModel(o.model)
  const res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(o.timeoutMs ?? 60_000),
    body: JSON.stringify(geminiRequest(o)),
  })
  if (res.status === 429 || res.status === 503) throw new RateLimitError(`Gemini ${res.status === 429 ? "rate limited" : "overloaded"}`)
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const body = (await res.json()) as GeminiResponse
  return { ...parseGeminiResponse(body), model, provider: "gemini" }
}

export function geminiRequest(o: Pick<LlmOptions, "system" | "prompt" | "maxTokens" | "temperature">) {
  return {
    systemInstruction: { parts: [{ text: o.system }] },
    contents: [{ role: "user", parts: [{ text: o.prompt }] }],
    generationConfig: { temperature: o.temperature ?? 0.2, maxOutputTokens: o.maxTokens ?? 4096, responseMimeType: "application/json" },
  }
}

export interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
}

export function parseGeminiResponse(body: GeminiResponse): { json: unknown; usage: Usage } {
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? ""
  const usage: Usage = {
    tokensIn: body.usageMetadata?.promptTokenCount ?? 0,
    tokensOut: (body.usageMetadata?.candidatesTokenCount ?? 0) + (body.usageMetadata?.thoughtsTokenCount ?? 0),
    calls: 1,
  }
  if (!text) throw Object.assign(new Error(`Gemini returned no content (${body.candidates?.[0]?.finishReason ?? "no candidate"})`), { usage })
  return { json: parseJsonReply(text), usage }
}

async function groq(o: LlmOptions, fetchFn: typeof fetch): Promise<LlmReply> {
  const key = process.env.GROQ_API_KEY
  if (!key) throw new Error("GROQ_API_KEY is not set")
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
  const res = await fetchFn("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(o.timeoutMs ?? 60_000),
    body: JSON.stringify({
      model,
      temperature: o.temperature ?? 0.2,
      max_tokens: o.maxTokens ?? 4096,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: o.system },
        { role: "user", content: o.prompt },
      ],
    }),
  })
  if (res.status === 429) throw new RateLimitError("Groq rate limited")
  if (!res.ok) throw new Error(`Groq HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
  const usage: Usage = { tokensIn: body.usage?.prompt_tokens ?? 0, tokensOut: body.usage?.completion_tokens ?? 0, calls: 1 }
  return { json: parseJsonReply(body.choices?.[0]?.message?.content ?? ""), usage, model, provider: "groq" }
}

/** One budgeted JSON call. Throws BudgetStop when the run's budget says no. */
export async function llmJson(o: LlmOptions, budget: Budget): Promise<LlmReply> {
  const fetchFn = o.fetchFn ?? fetch
  if (!budget.allow(estimateTokens(o.system + o.prompt), o.maxTokens ?? 1500)) throw new BudgetStop(budget.stopped ?? "Budget reached")
  try {
    const r = await gemini(o, fetchFn)
    budget.record(r.usage)
    return r
  } catch (e) {
    const usage = (e as { usage?: Usage }).usage
    if (usage) budget.record(usage)
    else if (!(e instanceof RateLimitError)) budget.record({ tokensIn: 0, tokensOut: 0, calls: 1 })
    if (o.groqFallback && process.env.GROQ_API_KEY && e instanceof RateLimitError) {
      const r = await groq(o, fetchFn)
      budget.record(r.usage)
      return r
    }
    throw e
  }
}
