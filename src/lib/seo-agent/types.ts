import type { FaqItem, SeoEntityType } from "@/lib/seo/types"

/**
 * Shared shapes for the SEO autopilot. Pure types: imported by the engine, the API
 * routes and the admin UI alike.
 */

export const AGENT_IDS = ["meta", "answer", "links", "freshness", "body"] as const
export type AgentId = (typeof AGENT_IDS)[number]

export const AGENT_MODES = ["off", "propose", "autopilot"] as const
export type AgentMode = (typeof AGENT_MODES)[number]

export const TASK_STATUSES = ["QUEUED", "RUNNING", "BATCHED", "PROPOSED", "APPLIED", "REJECTED", "BLOCKED", "FAILED", "SKIPPED", "STALE", "REVERTED"] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]
/** Statuses that keep a task "open" (it owns the page + agent slot). */
export const OPEN_TASK_STATUSES: TaskStatus[] = ["QUEUED", "RUNNING", "BATCHED", "PROPOSED"]

export const PROPOSAL_STATUSES = ["PENDING", "APPLIED", "REJECTED", "BLOCKED", "STALE", "REVERTED", "FAILED"] as const
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number]

export type CheckStatus = "pass" | "warn" | "fail"
export interface CheckResult {
  id: string
  label: string
  status: CheckStatus
  detail?: string
}

export type Risk = "low" | "medium" | "high"

export interface RelatedLink {
  path: string
  title: string
}

/** Fields written into SeoPage overrides (the SEO layer). */
export interface SeoLayerPatch {
  metaTitle?: string | null
  metaDescription?: string | null
  focusKeyword?: string | null
  tldr?: string | null
  faq?: FaqItem[] | null
  noindex?: boolean
  relatedLinks?: RelatedLink[] | null
}

/** One proposal's change set. `content` holds body-text fields of the content row itself. */
export interface ChangeSet {
  seo?: SeoLayerPatch
  content?: Record<string, string>
}

export interface CriticVerdict {
  pass: boolean
  scores: { accuracy: number; helpfulness: number; policy: number; natural: number }
  reasons: string[]
}

export interface Usage {
  tokensIn: number
  tokensOut: number
  calls: number
}

export const ZERO_USAGE: Usage = { tokensIn: 0, tokensOut: 0, calls: 0 }

export interface PageRef {
  entityType: SeoEntityType
  entityId: string
}

export interface PriorityWeights {
  impressions: number
  views: number
  quickWin: number
  ai: number
  velocity: number
}

export interface EligibilityRules {
  minDecided: number
  minApprovalRate: number
  revertWindowDays: number
}

export interface Eligibility {
  eligible: boolean
  decided: number
  approved: number
  approvalRate: number
  humanReverts: number
  improved: number
  regressed: number
  /** Human-readable reasons autopilot is still locked. */
  missing: string[]
  /** 0..1 progress towards eligibility (for the UI ring). */
  progress: number
}
