/** Shared types for the SEO & AI-search command center (super admin only). */

export const SEO_ENTITY_TYPES = ["JOB", "PRIVATE_JOB", "RESULT", "ADMIT_CARD", "ANSWER_KEY", "ADMISSION", "SYLLABUS", "BLOG"] as const
export type SeoEntityType = (typeof SEO_ENTITY_TYPES)[number]

export const SEO_ENTITY_LABEL: Record<SeoEntityType, string> = {
  JOB: "Gov job",
  PRIVATE_JOB: "Private job",
  RESULT: "Result",
  ADMIT_CARD: "Admit card",
  ANSWER_KEY: "Answer key",
  ADMISSION: "Admission",
  SYLLABUS: "Syllabus",
  BLOG: "Blog post",
}

/** Public detail route prefix for each type (mirrors DETAIL_ROUTE in src/lib/cache.ts). */
export const SEO_DETAIL_PREFIX: Record<SeoEntityType, string> = {
  JOB: "/apply",
  PRIVATE_JOB: "/private-jobs",
  RESULT: "/result",
  ADMIT_CARD: "/admit-card",
  ANSWER_KEY: "/answer-key",
  ADMISSION: "/admission",
  SYLLABUS: "/syllabus",
  BLOG: "/blog",
}

/** ContentKind used by revalidatePublicContent for each type. */
export const SEO_CONTENT_KIND = {
  JOB: "job",
  PRIVATE_JOB: "private-job",
  RESULT: "result",
  ADMIT_CARD: "admit-card",
  ANSWER_KEY: "answer-key",
  ADMISSION: "admission",
  SYLLABUS: "syllabus",
  BLOG: "blog",
} as const satisfies Record<SeoEntityType, string>

export function isSeoEntityType(v: unknown): v is SeoEntityType {
  return typeof v === "string" && (SEO_ENTITY_TYPES as readonly string[]).includes(v)
}

export function seoPath(type: SeoEntityType, slug: string): string {
  return `${SEO_DETAIL_PREFIX[type]}/${slug}`
}

export type IssueSeverity = "critical" | "warning" | "info"
export type IssueArea = "seo" | "ai" | "schema" | "freshness" | "eeat"

export interface SeoIssue {
  rule: string
  severity: IssueSeverity
  area: IssueArea
  message: string
}

export interface FaqItem {
  q: string
  a: string
}

/** Values a title / description template can use. */
export interface TemplateVars {
  title: string
  organization?: string | null
  state?: string | null
  year?: string | null
  lastDate?: string | null
  vacancies?: string | null
  type: string
  site: string
}

/** A content page reduced to what the audit needs. Built by src/lib/seo/entities.ts. */
export interface SeoDoc {
  type: SeoEntityType
  id: string
  slug: string
  path: string
  title: string
  live: boolean
  /** Plain-text body (HTML stripped). */
  body: string
  summary?: string | null
  /** Effective meta title / description after override → template → page default. */
  metaTitle: string
  metaDescription: string
  /** True when metaDescription is the page's automatic fallback (no override, no template). */
  autoDescription: boolean
  focusKeyword?: string | null
  tldr?: string | null
  faqCount: number
  noindex: boolean
  hasImage: boolean
  /** Primary date of the page (last date, result date, exam date, ...). */
  primaryDate?: Date | null
  /** When the opportunity closes (jobs / admissions). */
  closesAt?: Date | null
  officialLink?: string | null
  /** Facts that feed structured data and AI answers, e.g. vacancies, fee, age limit. */
  facts: Record<string, boolean>
  /** Schema fields required for this type's rich result that are missing. */
  schemaMissing: string[]
  thin: boolean
  /** Linked to its parent job (results / admit cards / answer keys / syllabus). */
  linked?: boolean
  updatedAt: Date
  createdAt: Date
  vars: TemplateVars
}

export interface AuditResult {
  seoScore: number
  aiScore: number
  issues: SeoIssue[]
  criticalCount: number
}

/** Shape of SeoSettings.templates. */
export type SeoTemplates = Partial<Record<SeoEntityType, { title?: string; description?: string; enabled?: boolean }>>
