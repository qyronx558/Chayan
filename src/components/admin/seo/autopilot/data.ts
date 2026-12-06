"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, fetcher } from "@/lib/api"
import { toast } from "@/components/ui/toast"
import type { AgentId, AgentMode, ChangeSet, CheckResult, CriticVerdict, Eligibility, EligibilityRules, PriorityWeights } from "@/lib/seo-agent/types"
import { SEO_KEY } from "../shared"

/** Client data layer of the autopilot workspace: typed responses, query keys, hooks. */

export const AP_KEY = [...SEO_KEY, "autopilot"] as const
const BASE = "/api/admin/seo/agent"

export interface AgentSettings {
  enabled: boolean
  scheduleEnabled: boolean
  modes: Record<AgentId, AgentMode>
  entityTypes: string[]
  maxTasksPerRun: number
  maxLlmCallsPerRun: number
  maxAppliesPerDay: number
  monthlyBudgetInr: number
  priceInPerMInr: number
  priceOutPerMInr: number
  minPriority: number
  cooldownDays: number
  rejectCooldownDays: number
  measureDays: number
  autoRevert: boolean
  criticMode: "all" | "body" | "off"
  draftModel: string | null
  criticModel: string | null
  groqFallback: boolean
  batchMode: boolean
  shards: number
  weights: PriorityWeights
  eligibility: EligibilityRules
  bannedPhrases: string[]
  maxKeywordDensity: number
  lastOutcomeAt: string | null
  updatedAt: string | null
  migrated: boolean
}

export interface RunRow {
  id: string
  trigger: string
  shard: string | null
  githubRunId: string | null
  status: string
  startedAt: string
  finishedAt: string | null
  triaged: number
  claimed: number
  proposed: number
  blocked: number
  applied: number
  failed: number
  llmCalls: number
  tokensIn: number
  tokensOut: number
  costMicros: number
  steps: { at: string; step: string; message: string }[] | null
  error: string | null
}

export interface AgentStat {
  id: AgentId
  mode: AgentMode
  eligibility: Eligibility
  queued: number
  pending: number
  applied30d: number
  proposed30d: number
  tokens30d: number
  costInr30d: number
  outcomes: { improved: number; neutral: number; regressed: number }
  series: { day: string; applied: number; proposed: number }[]
}

export interface ActivityRow {
  id: string
  agent: AgentId
  status: string
  path: string
  title: string
  autoApplied: boolean
  updatedAt: string
  seoBefore: number
  seoAfter: number
  aiBefore: number
  aiAfter: number
  outcomeLabel: string | null
}

export type OverviewResponse =
  | { success: true; migrated: false; settings: AgentSettings }
  | {
      success: true
      migrated: true
      settings: AgentSettings
      llmConfigured: boolean
      dispatchConfigured: boolean
      nextRunAt: string | null
      lastRun: RunRow | null
      kpis: {
        applied30d: number
        seoLift: number
        aiLift: number
        approvalRate: number | null
        clickLift: number | null
        measured: number
        improved: number
        spentInr: number
        budgetInr: number
        tokensMonth: number
        callsMonth: number
        dailyApplied: number[]
      }
      pipeline: { queued: number; running: number; pending: number; blocked: number; applied: number; rejected: number; reverted: number; measured: number }
      agents: AgentStat[]
      activity: ActivityRow[]
    }

export interface ProposalRow {
  id: string
  agent: AgentId
  entityType: string
  entityId: string
  path: string
  title: string
  status: string
  risk: "low" | "medium" | "high"
  fields: string[]
  seoBefore: number
  seoAfter: number
  aiBefore: number
  aiAfter: number
  gain: number
  fails: number
  warns: number
  autoApplied: boolean
  appliedAt: string | null
  decidedAt: string | null
  outcomeLabel: string | null
  outcomeAt: string | null
  costMicros: number
  createdAt: string
  rejectReason: string | null
}

export interface ProposalDetailResponse {
  success: true
  proposal: ProposalRow & {
    before: ChangeSet & { view: Record<string, string> }
    after: ChangeSet
    checks: CheckResult[]
    critic: CriticVerdict | null
    model: string | null
    promptVersion: string | null
    tokensIn: number
    tokensOut: number
    baseline: Record<string, number | string | null> | null
    outcome: Record<string, number | string | null> | null
    task: { reasons: string[]; priority: number; source: string; attempts: number }
  }
  page: { seoScore: number; aiScore: number; views7d: number; searchVisits7d: number; aiVisits7d: number; gscClicks: number; gscImpressions: number; gscCtr: number | null; gscPosition: number | null } | null
  queries: { query: string; clicks: number; impressions: number; position: number }[]
  others: { id: string; agent: AgentId; status: string; createdAt: string }[]
}

export interface InboxFilters {
  status: string
  agent: string[]
  type: string[]
  risk: string[]
  checks: "" | "clean" | "warn" | "fail"
  gain: number
  q: string
  sort: "newest" | "oldest" | "gain" | "applied"
  auto?: "" | "true" | "false"
  outcome?: string
}

export const DEFAULT_INBOX: InboxFilters = { status: "PENDING", agent: [], type: [], risk: [], checks: "", gain: 0, q: "", sort: "newest" }

export function inboxQuery(f: InboxFilters, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams()
  p.set("status", f.status)
  if (f.agent.length) p.set("agent", f.agent.join(","))
  if (f.type.length) p.set("type", f.type.join(","))
  if (f.risk.length) p.set("risk", f.risk.join(","))
  if (f.checks) p.set("checks", f.checks)
  if (f.gain) p.set("gain", String(f.gain))
  if (f.q) p.set("q", f.q)
  if (f.auto) p.set("auto", f.auto)
  if (f.outcome) p.set("outcome", f.outcome)
  p.set("sort", f.sort)
  for (const [k, v] of Object.entries(extra)) p.set(k, v)
  return p.toString()
}

/** Pauses refetching while the browser tab is hidden (the desk's pattern). */
const visible = () => typeof document === "undefined" || document.visibilityState === "visible"

export function useOverview() {
  return useQuery({ queryKey: [...AP_KEY, "overview"], queryFn: () => fetcher<OverviewResponse>(`${BASE}/overview`), refetchInterval: () => (visible() ? 60_000 : false) })
}

export function useProposals(f: InboxFilters) {
  return useQuery({
    queryKey: [...AP_KEY, "proposals", f],
    queryFn: () => fetcher<{ success: true; total: number; items: ProposalRow[]; counts: Record<string, number> }>(`${BASE}/proposals?${inboxQuery(f, { limit: "500" })}`),
    placeholderData: keepPreviousData,
  })
}

export function useProposal(id: string | null) {
  return useQuery({ queryKey: [...AP_KEY, "proposal", id], queryFn: () => fetcher<ProposalDetailResponse>(`${BASE}/proposals/${id}`), enabled: !!id })
}

/** Mutation that toasts, then refreshes every autopilot query (and the desk's, since pages changed). */
export function useAp<TBody = unknown, TRes = unknown>(method: "post" | "patch" | "delete", url: string | ((b: TBody) => string), success?: string | ((r: TRes, b: TBody) => string | null)) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: TBody) => {
      const u = typeof url === "function" ? url(body) : url
      return method === "delete" ? api.delete<TRes>(u) : api[method]<TRes>(u, body)
    },
    onSuccess: (r, b) => {
      const msg = typeof success === "function" ? success(r, b) : success
      if (msg) toast(msg, "success")
      qc.invalidateQueries({ queryKey: SEO_KEY })
    },
    onError: (e: Error) => toast(e.message, "destructive"),
  })
}

export const AP_BASE = BASE

export const inr = (v: number, digits = 0) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits })}`
export const inrSmall = (v: number) => (v > 0 && v < 1 ? `₹${v.toFixed(2)}` : inr(v, v < 100 ? 1 : 0))
