import { sanitizeRichHtml } from "@/lib/sanitize-rich"
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/seo/templates"
import type { FaqItem } from "@/lib/seo/types"
import type { CheckResult } from "../types"
import { BUILT_IN_BANNED } from "../banned"

export { BUILT_IN_BANNED }

/**
 * Gate 4: Google spam policies and AdSense rules, as deterministic checks.
 * Clickbait, promises, fake urgency, keyword stuffing, shouting, hidden text,
 * unsafe markup, lost links and broken FAQ shape all fail here.
 */


/**
 * Markup the agent may not ADD (it may keep what the author already had):
 * media, embeds, inline styles, classes, scripts and forms.
 */
const RISKY_MARKUP: [string, RegExp][] = [
  ["image", /<img/gi],
  ["embed", /<(iframe|video|audio|object|embed)/gi],
  ["inline style", /\sstyle\s*=/gi],
  ["class", /\sclass\s*=/gi],
  ["script", /<script/gi],
  ["form", /<(form|input|button)/gi],
]

export function addedRiskyMarkup(before: string, after: string): string[] {
  return RISKY_MARKUP.filter(([, re]) => (after.match(re) ?? []).length > (before.match(re) ?? []).length).map(([name]) => name)
}

/** Tag and attribute names in order: what a sanitizer would change, ignoring entity and quote formatting. */
export function markupSignature(html: string): string {
  return [...html.matchAll(/<\/?([a-zA-Z][\w-]*)([^>]*)>/g)]
    .map((m) => `${m[0].startsWith("</") ? "/" : ""}${m[1].toLowerCase()}[${[...m[2].matchAll(/([a-zA-Z_:][-\w:.]*)\s*(?==)/g)].map((x) => x[1].toLowerCase()).sort().join(",")}]`)
    .join(" ")
}

export function hrefs(html: string): string[] {
  return [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].trim())
}

export interface PolicyInput {
  /** Text the draft would publish, by field. */
  texts: { field: string; value: string; before?: string | null; html?: boolean }[]
  faq?: FaqItem[] | null
  focusKeyword?: string | null
  officialLink?: string | null
  bannedExtra?: string[]
  maxKeywordDensity?: number
}

const LIMITS: Record<string, [number, number]> = {
  metaTitle: [20, TITLE_MAX + 5],
  metaDescription: [70, DESCRIPTION_MAX + 10],
  focusKeyword: [3, 80],
  tldr: [80, 600],
  excerpt: [60, 400],
  summary: [60, 1500],
}

function words(s: string): string[] {
  return s.toLowerCase().replace(/<[^>]+>/g, " ").split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}

export function keywordDensity(text: string, keyword: string): number {
  const w = words(text)
  const k = words(keyword)
  if (!w.length || !k.length) return 0
  let hits = 0
  for (let i = 0; i + k.length <= w.length; i++) if (k.every((x, j) => w[i + j] === x)) hits++
  return (hits * k.length) / w.length
}

export function checkPolicy(p: PolicyInput): CheckResult[] {
  const out: CheckResult[] = []
  const all = p.texts.map((t) => t.value).concat((p.faq ?? []).flatMap((f) => [f.q, f.a])).join("\n")
  const lower = all.toLowerCase()

  // Misleading claims / clickbait
  const banned = [...BUILT_IN_BANNED, ...(p.bannedExtra ?? [])].filter((b) => lower.includes(b.toLowerCase()))
  const shouting = (all.match(/\b[A-Z]{6,}\b/g) ?? []).length > 2 || /!{2,}/.test(all)
  out.push(
    banned.length || shouting
      ? { id: "clickbait", label: "No clickbait or false promises", status: "fail", detail: banned.length ? `Contains: ${banned.slice(0, 5).join(", ")}` : "Shouting (all caps or !!)." }
      : { id: "clickbait", label: "No clickbait or false promises", status: "pass" }
  )

  // Keyword stuffing
  const max = p.maxKeywordDensity ?? 0.035
  const title = p.texts.find((t) => t.field === "metaTitle")?.value ?? ""
  const titleWords = words(title)
  const repeated = titleWords.filter((w, i) => w.length > 3 && titleWords.indexOf(w) !== i)
  const bodyText = p.texts.filter((t) => !["metaTitle", "focusKeyword"].includes(t.field)).map((t) => t.value).join(" ")
  const density = p.focusKeyword && words(bodyText).length >= 80 ? keywordDensity(bodyText, p.focusKeyword) : 0
  const tripled = titleWords.some((w) => w.length > 3 && titleWords.filter((x) => x === w).length > 2)
  out.push(
    tripled || density > max
      ? { id: "stuffing", label: "No keyword stuffing", status: "fail", detail: tripled ? `Title repeats "${repeated[0]}".` : `Keyword density ${(density * 100).toFixed(1)}% (max ${(max * 100).toFixed(1)}%).` }
      : { id: "stuffing", label: "No keyword stuffing", status: "pass" }
  )

  // Lengths
  const bad: string[] = []
  for (const t of p.texts) {
    const lim = LIMITS[t.field]
    if (!lim) continue
    const len = t.value.trim().length
    if (len < lim[0] || len > lim[1]) bad.push(`${t.field} ${len} chars (${lim[0]}-${lim[1]})`)
  }
  if (p.focusKeyword && title && !title.toLowerCase().includes(p.focusKeyword.toLowerCase())) bad.push("focus keyword not in title")
  out.push(bad.length ? { id: "length", label: "Lengths fit search results", status: "warn", detail: bad.join("; ") } : { id: "length", label: "Lengths fit search results", status: "pass" })

  // FAQ: shape, and plain text so the FAQPage JSON-LD matches what readers see.
  if (p.faq) {
    const issues: string[] = []
    if (p.faq.length < 2 || p.faq.length > 8) issues.push(`${p.faq.length} questions (2-8)`)
    const qs = new Set<string>()
    for (const f of p.faq) {
      if (!f.q.trim().endsWith("?")) issues.push(`"${f.q.slice(0, 40)}" is not a question`)
      if (/<[^>]+>/.test(f.q + f.a)) issues.push("HTML inside FAQ")
      if (f.a.trim().length < 20 || f.a.length > 500) issues.push(`answer to "${f.q.slice(0, 30)}" is ${f.a.trim().length} chars`)
      const k = f.q.toLowerCase().replace(/\W+/g, " ").trim()
      if (qs.has(k)) issues.push("duplicate question")
      qs.add(k)
    }
    out.push(issues.length ? { id: "faq", label: "FAQ valid for rich results", status: "fail", detail: issues.slice(0, 4).join("; ") } : { id: "faq", label: "FAQ valid for rich results", status: "pass", detail: "Plain text, so FAQPage schema matches the visible FAQ." })
  }

  // HTML: safe, no hidden text, links kept, official link kept.
  for (const t of p.texts.filter((x) => x.html)) {
    const hiddenRe = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|<[^>]*\shidden(?:[\s=>/])/gi
    const hidden = (t.value.match(hiddenRe) ?? []).length > ((t.before ?? "").match(hiddenRe) ?? []).length
    const unsafe = markupSignature(sanitizeRichHtml(t.value)) !== markupSignature(t.value)
    const added = addedRiskyMarkup(t.before ?? "", t.value)
    out.push(
      hidden || unsafe || added.length
        ? { id: `markup:${t.field}`, label: "Clean markup, no hidden text", status: "fail", detail: hidden ? "Adds hidden text." : unsafe ? "Contains markup the site's sanitizer would strip." : `Adds ${added.join(", ")}.` }
        : { id: `markup:${t.field}`, label: "Clean markup, no hidden text", status: "pass" }
    )
    if (t.before != null) {
      const was = new Set(hrefs(t.before))
      const now = new Set(hrefs(t.value))
      const lost = [...was].filter((h) => !now.has(h))
      const added = [...now].filter((h) => !was.has(h))
      out.push(
        lost.length || added.length
          ? { id: `links:${t.field}`, label: "Links unchanged", status: "fail", detail: [lost.length ? `removed ${lost.slice(0, 3).join(", ")}` : "", added.length ? `added ${added.slice(0, 3).join(", ")}` : ""].filter(Boolean).join("; ") }
          : { id: `links:${t.field}`, label: "Links unchanged", status: "pass" }
      )
    }
  }
  if (p.officialLink) {
    const lost = p.texts.filter((t) => t.before?.includes(p.officialLink!) && !t.value.includes(p.officialLink!))
    if (lost.length) out.push({ id: "official", label: "Official source kept", status: "fail", detail: "The official link was removed." })
  }
  return out
}
