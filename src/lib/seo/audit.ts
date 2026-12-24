import type { AuditResult, IssueArea, IssueSeverity, SeoDoc, SeoIssue } from "./types"

/**
 * Pure audit rules: one SeoDoc in, scores + issues out. No I/O, so the scan can run
 * thousands of pages in memory and the unit tests can pin every rule.
 */

const WEIGHT: Record<IssueSeverity, number> = { critical: 25, warning: 10, info: 3 }
const SEO_AREAS: IssueArea[] = ["seo", "schema", "freshness", "eeat"]
const AI_AREAS: IssueArea[] = ["ai", "eeat", "schema"]
const DAY = 86_400_000

const MIN_WORDS: Record<SeoDoc["type"], [number, IssueSeverity]> = {
  JOB: [0, "info"],
  BLOG: [300, "warning"],
  PRIVATE_JOB: [80, "warning"],
  ADMISSION: [60, "warning"],
  RESULT: [40, "info"],
  ADMIT_CARD: [40, "info"],
  ANSWER_KEY: [40, "info"],
  SYLLABUS: [40, "info"],
}

export function wordCount(text: string | null | undefined): number {
  if (!text) return 0
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

export function stripHtml(html: string | null | undefined): string {
  if (!html) return ""
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|li|h[1-6]|tr|div)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
}

/** Types whose value depends on dates: they go stale fast. */
const TIME_SENSITIVE = new Set(["JOB", "PRIVATE_JOB", "ADMIT_CARD", "ADMISSION", "ANSWER_KEY"])

export function auditDoc(doc: SeoDoc, now: Date = new Date()): AuditResult {
  const issues: SeoIssue[] = []
  const add = (rule: string, severity: IssueSeverity, area: IssueArea, message: string) => issues.push({ rule, severity, area, message })

  // ── Classic SEO ──
  const titleLen = doc.metaTitle.trim().length
  if (!titleLen) add("title_missing", "critical", "seo", "Page has no title.")
  else if (titleLen < 25) add("title_short", "warning", "seo", `Title is short (${titleLen} chars). Aim for 35–65 with the exam name and year.`)
  else if (titleLen > 70) add("title_long", "warning", "seo", `Title is ${titleLen} chars; Google cuts it near 60–65.`)

  const descLen = doc.metaDescription.trim().length
  if (!descLen) add("desc_missing", "warning", "seo", "No meta description: Google will pick random page text.")
  else if (descLen < 70) add("desc_short", "info", "seo", `Meta description is short (${descLen} chars).`)
  else if (descLen > 170) add("desc_long", "info", "seo", `Meta description is ${descLen} chars; it will be truncated.`)
  if (doc.autoDescription && descLen) add("desc_auto", "info", "seo", "Meta description is auto-generated. Write one or enable a template.")

  const words = wordCount(doc.body)
  if (doc.thin) add("thin_content", "critical", "seo", "Thin page: too few facts, so Google may choose not to index it. Add details from the official notice.")
  else if (doc.type !== "JOB") {
    // Gov jobs are judged by their facts (isThinJob above); documents are short by nature.
    const [min, severity] = MIN_WORDS[doc.type]
    if (words < min) add("low_word_count", severity, "seo", `Only ${words} words of content (aim for ${min}+).`)
  }

  if (doc.slug.length > 95) add("slug_long", "info", "seo", "URL slug is very long.")
  if (/[A-Z_]|--/.test(doc.slug)) add("slug_format", "info", "seo", "Slug has uppercase, underscores or double dashes.")

  if (doc.focusKeyword) {
    const kw = doc.focusKeyword.toLowerCase()
    if (!doc.metaTitle.toLowerCase().includes(kw)) add("keyword_not_in_title", "warning", "seo", `Focus keyword "${doc.focusKeyword}" is not in the title.`)
    if (!doc.metaDescription.toLowerCase().includes(kw)) add("keyword_not_in_desc", "info", "seo", `Focus keyword "${doc.focusKeyword}" is not in the description.`)
  }

  if (doc.noindex) add("noindex", "info", "seo", "Marked noindex by a super admin.")
  if (doc.type === "BLOG" && !doc.hasImage) add("no_image", "info", "seo", "Blog post has no cover image (hurts Discover and social cards).")

  // ── Freshness ──
  if (doc.closesAt && doc.closesAt.getTime() < now.getTime() && doc.live && !doc.noindex) {
    const days = Math.floor((now.getTime() - doc.closesAt.getTime()) / DAY)
    add("expired_indexed", days > 7 ? "warning" : "info", "freshness", `Closed ${days} day(s) ago. Link it to the result or admit card, or update it.`)
  }
  const ageDays = (now.getTime() - doc.updatedAt.getTime()) / DAY
  if (TIME_SENSITIVE.has(doc.type) && doc.live && ageDays > 45 && !(doc.closesAt && doc.closesAt < now)) {
    add("stale", "info", "freshness", `Not updated for ${Math.floor(ageDays)} days.`)
  }

  // ── Structured data ──
  for (const field of doc.schemaMissing) add(`schema_${field}`, "warning", "schema", `Rich result field missing: ${field}.`)

  // ── E-E-A-T ──
  if (!doc.officialLink && doc.type !== "BLOG") add("no_official_source", "warning", "eeat", "No official notification / source link. Readers and AI engines trust cited sources.")
  if (doc.linked === false) add("orphan_chain", "info", "seo", "Not linked to its parent job: internal link chain (job → admit card → result) is broken.")

  // ── AI search readiness (GEO / AEO) ──
  const directAnswer = (doc.tldr ?? "").trim() || (doc.summary ?? "").trim()
  if (directAnswer.length < 80) add("ai_no_direct_answer", "warning", "ai", "No short direct-answer summary at the top. AI engines quote pages that answer in the first lines.")
  if (doc.faqCount === 0) add("ai_no_faq", "info", "ai", "No FAQ block. FAQs map directly onto the questions people ask AI assistants.")
  const factCount = Object.values(doc.facts).filter(Boolean).length
  const factTotal = Object.keys(doc.facts).length
  if (factTotal > 0 && factCount < Math.ceil(factTotal / 2)) add("ai_few_facts", "warning", "ai", `Only ${factCount}/${factTotal} key facts (dates, fee, eligibility…) are filled in.`)
  if (TIME_SENSITIVE.has(doc.type) && !doc.primaryDate) add("ai_no_dates", "warning", "ai", "No explicit date. Answer engines skip time-sensitive pages without clear dates.")
  if (!/\n|•|- |\d\./.test(doc.body) && words > 0 && doc.type === "BLOG") add("ai_no_structure", "info", "ai", "Body is one block of text. Use headings, lists and tables.")

  const score = (areas: IssueArea[]) =>
    Math.max(0, 100 - issues.filter((i) => areas.includes(i.area)).reduce((s, i) => s + WEIGHT[i.severity], 0))

  return {
    seoScore: score(SEO_AREAS),
    aiScore: score(AI_AREAS),
    issues,
    criticalCount: issues.filter((i) => i.severity === "critical").length,
  }
}

/** Adds duplicate-title issues across a batch (titles compared case- and punctuation-insensitive). */
export function markDuplicateTitles(items: { doc: SeoDoc; audit: AuditResult }[]): number {
  const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
  const groups = new Map<string, number>()
  for (const { doc } of items) if (doc.live) groups.set(key(doc.metaTitle), (groups.get(key(doc.metaTitle)) ?? 0) + 1)
  let marked = 0
  for (const item of items) {
    const n = groups.get(key(item.doc.metaTitle)) ?? 0
    if (item.doc.live && n > 1) {
      item.audit.issues.push({ rule: "duplicate_title", severity: "warning", area: "seo", message: `${n} pages share this title; they compete with each other.` })
      item.audit.seoScore = Math.max(0, item.audit.seoScore - WEIGHT.warning)
      marked++
    }
  }
  return marked
}

/** Severity-weighted site health: average SEO score, dragged down by critical issues. */
export function siteHealth(pages: { seoScore: number; criticalCount: number }[]): number {
  if (!pages.length) return 0
  const avg = pages.reduce((s, p) => s + p.seoScore, 0) / pages.length
  const critShare = pages.filter((p) => p.criticalCount > 0).length / pages.length
  return Math.round(Math.max(0, avg - critShare * 30))
}
