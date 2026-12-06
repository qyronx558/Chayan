import type { SeoEntityType } from "@/lib/seo/types"
import type { AgentId, AgentMode } from "./types"

/**
 * The agent registry: one declaration per agent. The runner, triage, settings
 * validation, API filters and the whole admin workspace are generated from this
 * list, so adding an agent is one module in ./agents plus one entry here.
 *
 * Pure data (no server imports) so client components can import it.
 */

export type BodyField = "content" | "excerpt" | "summary" | "description"

export interface AgentDef {
  id: AgentId
  label: string
  /** One line for cards and tooltips. */
  description: string
  /** lucide-react icon name, resolved in the UI. */
  icon: "Type" | "MessageSquareQuote" | "Link2" | "CalendarClock" | "PenLine"
  /** Audit rules (src/lib/seo/audit.ts) this agent can fix. Triage uses them. */
  fixes: string[]
  /** What the agent writes, shown in the UI and enforced by the protected-field check. */
  writes: string[]
  usesLlm: boolean
  /** Pages per LLM call. */
  batchSize: number
  /** Autopilot may never be switched on for agents where this is false. */
  autopilotAllowed: boolean
  /** Relative work cost for the priority formula (0 = free, deterministic). */
  cost: number
  /** "improve": the SEO or AI score must rise. "no-regress": it must not fall. */
  scoreGate: "improve" | "no-regress"
  promptVersion: string
  defaultMode: AgentMode
  /** Content types it works on. */
  types: readonly SeoEntityType[]
}

const ALL: readonly SeoEntityType[] = ["JOB", "PRIVATE_JOB", "RESULT", "ADMIT_CARD", "ANSWER_KEY", "ADMISSION", "SYLLABUS", "BLOG"]

/** SEO-layer fields each agent may write (SeoPage overrides). */
export const SEO_LAYER_FIELDS: Record<AgentId, string[]> = {
  meta: ["metaTitle", "metaDescription", "focusKeyword"],
  answer: ["tldr", "faq"],
  links: ["relatedLinks"],
  freshness: ["noindex", "relatedLinks"],
  body: [],
}

/**
 * Body-text fields the body agent may rewrite, per content type. Every other column
 * (dates, fees, vacancies, eligibility, links, status…) is a protected fact field.
 */
export const BODY_FIELDS: Record<SeoEntityType, BodyField[]> = {
  BLOG: ["content", "excerpt"],
  JOB: ["summary"],
  PRIVATE_JOB: ["description"],
  RESULT: ["description"],
  ADMIT_CARD: ["description"],
  ANSWER_KEY: ["description"],
  ADMISSION: ["description"],
  SYLLABUS: ["description"],
}

/** Body fields that hold HTML (sanitized before saving). */
export const HTML_FIELDS: Partial<Record<SeoEntityType, BodyField[]>> = {
  BLOG: ["content"],
  PRIVATE_JOB: ["description"],
  RESULT: ["description"],
  ADMIT_CARD: ["description"],
  ANSWER_KEY: ["description"],
  ADMISSION: ["description"],
  SYLLABUS: ["description"],
}

export const AGENTS: AgentDef[] = [
  {
    id: "meta",
    label: "Meta writer",
    description: "Rewrites search titles, meta descriptions and focus keywords so pages earn the click.",
    icon: "Type",
    fixes: ["title_missing", "title_short", "title_long", "desc_missing", "desc_short", "desc_long", "desc_auto", "keyword_not_in_title", "keyword_not_in_desc", "duplicate_title"],
    writes: ["Meta title", "Meta description", "Focus keyword"],
    usesLlm: true,
    batchSize: 6,
    autopilotAllowed: true,
    cost: 1,
    scoreGate: "improve",
    promptVersion: "meta@1",
    defaultMode: "propose",
    types: ALL,
  },
  {
    id: "answer",
    label: "Answer engine",
    description: "Adds a direct-answer summary and a fact-only FAQ so AI assistants and featured snippets quote the page.",
    icon: "MessageSquareQuote",
    fixes: ["ai_no_direct_answer", "ai_no_faq"],
    writes: ["Quick answer (TL;DR)", "FAQ + FAQPage schema"],
    usesLlm: true,
    batchSize: 3,
    autopilotAllowed: true,
    cost: 1.5,
    scoreGate: "improve",
    promptVersion: "answer@1",
    defaultMode: "propose",
    types: ALL,
  },
  {
    id: "links",
    label: "Internal linker",
    description: "Links each page to its job, admit card, result and closest siblings. Pure database work, no AI cost.",
    icon: "Link2",
    fixes: [],
    writes: ["Related links block"],
    usesLlm: false,
    batchSize: 50,
    autopilotAllowed: true,
    cost: 0,
    scoreGate: "no-regress",
    promptVersion: "links@1",
    defaultMode: "propose",
    types: ALL,
  },
  {
    id: "freshness",
    label: "Freshness keeper",
    description: "Closed pages still in Google: hides them from search and points readers to the result or admit card that replaced them.",
    icon: "CalendarClock",
    fixes: ["expired_indexed"],
    writes: ["noindex", "Link to the follow-up page"],
    usesLlm: false,
    batchSize: 50,
    autopilotAllowed: true,
    cost: 0,
    scoreGate: "no-regress",
    promptVersion: "freshness@1",
    defaultMode: "propose",
    types: ["JOB", "PRIVATE_JOB", "ADMISSION", "ADMIT_CARD", "ANSWER_KEY"],
  },
  {
    id: "body",
    label: "Body editor",
    description: "Restructures thin or wall-of-text copy: direct answer first, headings, lists. Never changes a fact. Always needs approval.",
    icon: "PenLine",
    fixes: ["low_word_count", "ai_no_structure"],
    writes: ["Blog body and excerpt", "Description / summary text"],
    usesLlm: true,
    batchSize: 1,
    autopilotAllowed: false,
    cost: 4,
    scoreGate: "improve",
    promptVersion: "body@1",
    defaultMode: "off",
    types: ALL,
  },
]

export const AGENT_BY_ID: Record<AgentId, AgentDef> = Object.fromEntries(AGENTS.map((a) => [a.id, a])) as Record<AgentId, AgentDef>

export function agentLabel(id: string): string {
  return AGENT_BY_ID[id as AgentId]?.label ?? id
}
