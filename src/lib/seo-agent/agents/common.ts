import type { SeoDoc, SeoEntityType } from "@/lib/seo/types"
import type { Budget } from "../budget"
import type { AgentSettingsView } from "../settings"
import type { ChangeSet, RelatedLink, Usage } from "../types"

/** What every agent receives for one page, loaded by the runner in one DB burst. */
export interface AgentPage {
  taskId: string
  entityType: SeoEntityType
  entityId: string
  doc: SeoDoc
  /** Current SeoPage override values (raw: null = none). */
  overrides: {
    metaTitle: string | null
    metaDescription: string | null
    focusKeyword: string | null
    tldr: string | null
    faq: unknown
    noindex: boolean
    relatedLinks: unknown
  }
  /** Current body-text values (body agent only). */
  content?: Record<string, string | null>
  /** Candidate internal links (links agent only). */
  linkCandidates?: RelatedLink[]
  /** The page that replaced a closed one: its result or admit card (freshness agent only). */
  successor?: RelatedLink | null
  sourceHash: string
}

/** Raw values to restore on revert, plus the effective text a reviewer compares against. */
export interface ProposalBefore extends ChangeSet {
  view: Record<string, string>
}

export interface Draft {
  taskId: string
  change: ChangeSet
  before: ProposalBefore
  usage: Usage
  model?: string
  /** Set when the agent could not produce a draft for this page. */
  error?: string
  /** Set when there is nothing worth changing (task closes as SKIPPED). */
  skip?: string
}

export interface AgentContext {
  budget: Budget
  settings: AgentSettingsView
  fetchFn?: typeof fetch
  log: (m: string) => void
}

export type AgentRunner = (pages: AgentPage[], ctx: AgentContext) => Promise<Draft[]>

export const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")

/** Splits usage of one call evenly over the pages it covered. */
export function share(u: Usage, n: number, i: number): Usage {
  const part = (x: number) => Math.floor(x / n) + (i < x % n ? 1 : 0)
  return { tokensIn: part(u.tokensIn), tokensOut: part(u.tokensOut), calls: i === 0 ? u.calls : 0 }
}

export function chunk<T>(xs: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += size) out.push(xs.slice(i, i + size))
  return out
}

export function itemsById(raw: unknown): Map<string, Record<string, unknown>> {
  const items = (raw as { items?: unknown[] })?.items
  const out = new Map<string, Record<string, unknown>>()
  if (Array.isArray(items)) for (const it of items) if (it && typeof it === "object" && typeof (it as { id?: unknown }).id === "string") out.set((it as { id: string }).id, it as Record<string, unknown>)
  return out
}
