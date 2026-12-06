import { auditDoc, stripHtml } from "@/lib/seo/audit"
import { faqList } from "@/lib/seo/entities"
import type { AuditResult, SeoDoc } from "@/lib/seo/types"
import type { ChangeSet, CheckResult } from "../types"

/**
 * Gate 3: the change must make the page measurably better by the same rules the
 * Search Desk scores it with, and must not add a critical issue.
 */

/** The doc as it would look after the change (SEO layer + body text). */
export function applyToDoc(doc: SeoDoc, change: ChangeSet): SeoDoc {
  const s = change.seo ?? {}
  const next: SeoDoc = { ...doc }
  if (s.metaTitle !== undefined) next.metaTitle = s.metaTitle ?? doc.title
  if (s.metaDescription !== undefined) {
    next.metaDescription = s.metaDescription ?? ""
    next.autoDescription = !s.metaDescription
  }
  if (s.focusKeyword !== undefined) next.focusKeyword = s.focusKeyword
  if (s.tldr !== undefined) next.tldr = s.tldr
  if (s.faq !== undefined) next.faqCount = faqList(s.faq).length
  if (s.noindex !== undefined) next.noindex = s.noindex
  const c = change.content ?? {}
  if (c.content !== undefined || c.description !== undefined) next.body = stripHtml(c.content ?? c.description)
  if (c.summary !== undefined) {
    next.summary = c.summary
    // Gov-job body = summary + fact fields: swap the summary part only.
    if (doc.type === "JOB") next.body = doc.summary && doc.body.startsWith(doc.summary) ? c.summary + doc.body.slice(doc.summary.length) : [c.summary, doc.body].filter(Boolean).join("\n")
  }
  if (c.excerpt !== undefined) next.summary = c.excerpt
  return next
}

export function checkScore(before: AuditResult, after: AuditResult, gate: "improve" | "no-regress"): CheckResult {
  const dSeo = after.seoScore - before.seoScore
  const dAi = after.aiScore - before.aiScore
  const beforeCrit = new Set(before.issues.filter((i) => i.severity === "critical").map((i) => i.rule))
  const newCrit = after.issues.filter((i) => i.severity === "critical" && !beforeCrit.has(i.rule))
  const fixed = before.issues.filter((i) => !after.issues.some((j) => j.rule === i.rule)).map((i) => i.rule)
  const detail = `SEO ${before.seoScore} → ${after.seoScore}, AI ${before.aiScore} → ${after.aiScore}${fixed.length ? ` · fixes ${fixed.slice(0, 4).join(", ")}` : ""}`
  if (newCrit.length) return { id: "score", label: "Score improves", status: "fail", detail: `Adds a critical issue: ${newCrit.map((i) => i.rule).join(", ")}` }
  if (dSeo < 0 || dAi < 0) return { id: "score", label: "Score improves", status: "fail", detail: `Score would drop. ${detail}` }
  if (gate === "improve" && dSeo <= 0 && dAi <= 0) return { id: "score", label: "Score improves", status: "fail", detail: `No measurable gain. ${detail}` }
  return { id: "score", label: "Score improves", status: "pass", detail }
}

export function scoreChange(doc: SeoDoc, change: ChangeSet, gate: "improve" | "no-regress", now = new Date()) {
  const before = auditDoc(doc, now)
  const afterDoc = applyToDoc(doc, change)
  const after = auditDoc(afterDoc, now)
  return { before, after, afterDoc, check: checkScore(before, after, gate) }
}
