/** Traffic-source classification for SEO: search engines vs AI answer engines vs social. */

export type SeoSource = "ai" | "search" | "social" | "direct" | "other"

/** Hostname fragments → AI engine label. Checked before search engines (bing.com/chat, google AI overviews use plain google). */
export const AI_REFERRERS: { match: string; engine: string }[] = [
  { match: "chatgpt.com", engine: "ChatGPT" },
  { match: "chat.openai.com", engine: "ChatGPT" },
  { match: "perplexity.ai", engine: "Perplexity" },
  { match: "gemini.google.com", engine: "Gemini" },
  { match: "bard.google.com", engine: "Gemini" },
  { match: "copilot.microsoft.com", engine: "Copilot" },
  { match: "bing.com/chat", engine: "Copilot" },
  { match: "claude.ai", engine: "Claude" },
  { match: "you.com", engine: "You.com" },
  { match: "phind.com", engine: "Phind" },
  { match: "meta.ai", engine: "Meta AI" },
  { match: "deepseek.com", engine: "DeepSeek" },
  { match: "grok.com", engine: "Grok" },
]

export const SEARCH_REFERRERS = ["google.", "bing.com", "yahoo.", "duckduckgo.com", "yandex.", "baidu.com", "ecosia.org", "search.brave.com"]
export const SOCIAL_REFERRERS = ["facebook.com", "fb.com", "t.co", "twitter.com", "x.com", "instagram.com", "linkedin.com", "whatsapp", "wa.me", "t.me", "telegram", "youtube.com", "reddit.com", "quora.com", "pinterest."]

export function aiEngineFor(referrer: string | null | undefined, utmSource?: string | null): string | null {
  const r = `${referrer ?? ""} ${utmSource ?? ""}`.toLowerCase()
  if (!r.trim()) return null
  // OpenAI tags outbound links with utm_source=chatgpt.com
  for (const a of AI_REFERRERS) if (r.includes(a.match)) return a.engine
  return null
}

export function classifySource(referrer: string | null | undefined, utmSource?: string | null): SeoSource {
  if (aiEngineFor(referrer, utmSource)) return "ai"
  const r = `${referrer ?? ""} ${utmSource ?? ""}`.toLowerCase().trim()
  if (!r) return "direct"
  if (SEARCH_REFERRERS.some((s) => r.includes(s))) return "search"
  if (SOCIAL_REFERRERS.some((s) => r.includes(s))) return "social"
  return "other"
}

/**
 * SQL CASE expression classifying PageViewEvent rows, so traffic is aggregated in
 * one GROUP BY instead of loading events into memory. Kept in sync with classifySource.
 */
export function sourceCaseSql(): string {
  const col = `lower(coalesce("referrer", '') || ' ' || coalesce("utmSource", ''))`
  const like = (list: string[]) => list.map((m) => `${col} LIKE '%${m.replace(/'/g, "''")}%'`).join(" OR ")
  return `CASE
    WHEN ${like(AI_REFERRERS.map((a) => a.match))} THEN 'ai'
    WHEN trim(${col}) = '' THEN 'direct'
    WHEN ${like(SEARCH_REFERRERS)} THEN 'search'
    WHEN ${like(SOCIAL_REFERRERS)} THEN 'social'
    ELSE 'other' END`
}

/** AI crawlers a super admin can allow or block in robots.txt. */
export const AI_CRAWLERS: { name: string; owner: string; purpose: string }[] = [
  { name: "OAI-SearchBot", owner: "OpenAI", purpose: "ChatGPT search results (keep allowed to be cited)" },
  { name: "ChatGPT-User", owner: "OpenAI", purpose: "Pages a ChatGPT user asks it to open" },
  { name: "GPTBot", owner: "OpenAI", purpose: "Model training" },
  { name: "PerplexityBot", owner: "Perplexity", purpose: "Perplexity answers and citations" },
  { name: "Perplexity-User", owner: "Perplexity", purpose: "User-triggered fetches" },
  { name: "ClaudeBot", owner: "Anthropic", purpose: "Model training" },
  { name: "Claude-SearchBot", owner: "Anthropic", purpose: "Claude search citations" },
  { name: "Claude-User", owner: "Anthropic", purpose: "User-triggered fetches" },
  { name: "Google-Extended", owner: "Google", purpose: "Gemini training / grounding (does not affect Google Search)" },
  { name: "Applebot-Extended", owner: "Apple", purpose: "Apple Intelligence training" },
  { name: "Meta-ExternalAgent", owner: "Meta", purpose: "Meta AI training" },
  { name: "CCBot", owner: "Common Crawl", purpose: "Open dataset used to train many models" },
  { name: "Amazonbot", owner: "Amazon", purpose: "Alexa / Rufus answers" },
  { name: "DuckAssistBot", owner: "DuckDuckGo", purpose: "DuckAssist answers" },
]

/** Default: allow everything that can send traffic or citations; nothing blocked. */
export function defaultAiBots(): Record<string, boolean> {
  return Object.fromEntries(AI_CRAWLERS.map((c) => [c.name, true]))
}

/** Matches an AI crawler user agent (used when llms.txt is fetched). */
export function aiCrawlerFromUa(ua: string | null | undefined): string | null {
  const s = (ua ?? "").toLowerCase()
  if (!s) return null
  for (const c of AI_CRAWLERS) if (s.includes(c.name.toLowerCase())) return c.name
  return null
}
