import type { SeoEntityType, SeoTemplates, TemplateVars } from "./types"

export const TEMPLATE_TOKENS = ["title", "organization", "state", "year", "lastDate", "vacancies", "type", "site"] as const

export const TITLE_MAX = 65
export const DESCRIPTION_MAX = 160

/** Suggested defaults shown in the Templates tab (not applied until a super admin enables them). */
export const DEFAULT_TEMPLATES: Record<SeoEntityType, { title: string; description: string }> = {
  JOB: {
    title: "{title} – {vacancies} Posts, Last Date {lastDate}",
    description: "{title}: {vacancies} vacancies by {organization}. Check eligibility, age limit, fee, selection process and apply online before {lastDate}.",
  },
  PRIVATE_JOB: {
    title: "{title} at {organization}",
    description: "{organization} is hiring for {title}. See salary, experience, skills and how to apply.",
  },
  RESULT: {
    title: "{title} – Check Result {year}",
    description: "{title} declared by {organization}. Direct link to download the result, cut-off marks and next steps.",
  },
  ADMIT_CARD: {
    title: "{title} – Download Admit Card {year}",
    description: "{title} released by {organization}. Direct download link, exam date and instructions for candidates.",
  },
  ANSWER_KEY: {
    title: "{title} – Answer Key {year}",
    description: "{title} by {organization}. Download the answer key PDF and raise objections before the deadline.",
  },
  ADMISSION: {
    title: "{title} {year} – Apply by {lastDate}",
    description: "{title}: dates, fee, eligibility and how to apply. Last date {lastDate}.",
  },
  SYLLABUS: {
    title: "{title} – Syllabus & Exam Pattern {year}",
    description: "{title} by {organization}: full syllabus, exam pattern and PDF download.",
  },
  BLOG: {
    title: "{title}",
    description: "{title} – guide by the {site} team.",
  },
}

function clip(s: string, max: number): string {
  if (s.length <= max) return s
  const cut = s.slice(0, max - 1)
  const space = cut.lastIndexOf(" ")
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,–:-]+$/, "")}…`
}

/**
 * Fills {tokens} from vars. Segments whose token has no value are dropped with
 * their surrounding separator, so "{title} – {vacancies} Posts" with no vacancies
 * becomes just the title instead of "Title –  Posts".
 */
export function renderTemplate(template: string, vars: TemplateVars, max: number): string {
  const value = (k: string): string | null => {
    const v = (vars as unknown as Record<string, unknown>)[k]
    return v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim()
  }
  // Split on separators so a whole clause disappears when its token is empty.
  const parts = template.split(/(\s[–|-]\s|,\s|\.\s)/)
  const out: string[] = []
  for (let i = 0; i < parts.length; i += 2) {
    const seg = parts[i]
    const sep = i > 0 ? parts[i - 1] : ""
    let missing = false
    const filled = seg.replace(/\{(\w+)\}/g, (_m, k: string) => {
      const v = value(k)
      if (v === null) missing = true
      return v ?? ""
    })
    if (missing || !filled.trim()) continue
    out.push(out.length ? sep + filled : filled)
  }
  return clip(out.join("").replace(/\s+/g, " ").trim(), max)
}

export function templateFor(templates: SeoTemplates | null | undefined, type: SeoEntityType) {
  const t = templates?.[type]
  return t && t.enabled ? t : null
}

export interface ResolvedMeta {
  title: string
  description: string | null
  titleSource: "override" | "template" | "page"
  descriptionSource: "override" | "template" | "page"
}

/** override → enabled template → the page's own value. */
export function resolveMeta(
  type: SeoEntityType,
  vars: TemplateVars,
  override: { metaTitle?: string | null; metaDescription?: string | null } | null | undefined,
  templates: SeoTemplates | null | undefined,
  fallback: { title: string; description: string | null }
): ResolvedMeta {
  const tpl = templateFor(templates, type)
  const tTitle = tpl?.title ? renderTemplate(tpl.title, vars, TITLE_MAX) : ""
  const tDesc = tpl?.description ? renderTemplate(tpl.description, vars, DESCRIPTION_MAX) : ""
  const oTitle = override?.metaTitle?.trim()
  const oDesc = override?.metaDescription?.trim()
  return {
    title: oTitle || tTitle || fallback.title,
    description: oDesc || tDesc || fallback.description,
    titleSource: oTitle ? "override" : tTitle ? "template" : "page",
    descriptionSource: oDesc ? "override" : tDesc ? "template" : "page",
  }
}
