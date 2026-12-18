import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { cred } from "@/lib/seo/credentials"
import { answerDrafts, buildAnswerPrompt } from "./agents/answer"
import { chunk, type AgentPage, type Draft } from "./agents/common"
import { buildMetaPrompt, metaDrafts } from "./agents/meta"
import type { Budget } from "./budget"
import { agentModel, geminiRequest, parseGeminiResponse, type GeminiResponse } from "./llm"
import { ANSWER_SYSTEM, META_SYSTEM } from "./prompts"
import { AGENT_BY_ID } from "./registry"
import type { AgentSettingsView } from "./settings"
import type { AgentId } from "./types"
import { logAndReturn } from "@/lib/log-fallback"

/**
 * Gemini Batch API mode for large backfills (about half the price of live calls,
 * results within 24 h). A run submits its meta/answer work as one batch job; a later
 * run, inside its own wake window, collects the results and verifies them exactly
 * like live drafts. Nothing waits or polls in between.
 */

const API = "https://generativelanguage.googleapis.com/v1beta"
/** Batch requests are billed at roughly half the live price. */
const BATCH_PRICE_FACTOR = 0.5
const EXPIRE_MS = 48 * 3600_000

const SYSTEM: Partial<Record<AgentId, string>> = { meta: META_SYSTEM, answer: ANSWER_SYSTEM }
const PROMPT: Partial<Record<AgentId, (p: AgentPage[]) => string>> = { meta: buildMetaPrompt, answer: buildAnswerPrompt }
const DRAFTS: Partial<Record<AgentId, typeof metaDrafts>> = { meta: metaDrafts, answer: answerDrafts }

export async function submitBatches(groups: { agent: AgentId; pages: AgentPage[] }[], settings: AgentSettingsView, opts: { fetchFn?: typeof fetch; log?: (m: string) => void } = {}): Promise<number> {
  const fetchFn = opts.fetchFn ?? fetch
  const key = cred("GEMINI_API_KEY")
  let submitted = 0
  for (const g of groups) {
    const system = SYSTEM[g.agent]
    const build = PROMPT[g.agent]
    const taskIds = g.pages.map((p) => p.taskId)
    if (!key || !system || !build) {
      await prisma.seoAgentTask.updateMany({ where: { id: { in: taskIds } }, data: { status: "QUEUED" } })
      continue
    }
    const chunks = chunk(g.pages, AGENT_BY_ID[g.agent].batchSize).map((pages, i) => ({ key: `c${i}`, pages }))
    const model = agentModel(settings.draftModel)
    const res = await fetchFn(`${API}/models/${encodeURIComponent(model)}:batchGenerateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        batch: {
          display_name: `seo-autopilot-${g.agent}-${Date.now()}`,
          input_config: { requests: { requests: chunks.map((c) => ({ request: geminiRequest({ system, prompt: build(c.pages), maxTokens: 900 * c.pages.length + 200 }), metadata: { key: c.key } })) } },
        },
      }),
    }).catch(logAndReturn("seo-agent/batch", null))
    const body = (await res?.json().catch(() => null)) as { name?: string; error?: { message?: string } } | null
    if (!res?.ok || !body?.name) {
      opts.log?.(`${g.agent}: batch submit failed (${body?.error?.message ?? res?.status ?? "no response"}), tasks stay queued`)
      await prisma.seoAgentTask.updateMany({ where: { id: { in: taskIds } }, data: { status: "QUEUED" } })
      continue
    }
    await prisma.$transaction([
      prisma.seoAgentBatchJob.create({
        data: { name: body.name, agent: g.agent, taskIds, chunks: chunks.map((c) => ({ key: c.key, taskIds: c.pages.map((p) => p.taskId) })) as unknown as Prisma.InputJsonValue },
      }),
      prisma.seoAgentTask.updateMany({ where: { id: { in: taskIds } }, data: { status: "BATCHED" } }),
    ])
    submitted += taskIds.length
  }
  return submitted
}

interface BatchStatus {
  done?: boolean
  metadata?: { state?: string; output?: { inlinedResponses?: { inlinedResponses?: InlineResponse[] } } }
  response?: { inlinedResponses?: { inlinedResponses?: InlineResponse[] } | InlineResponse[] }
  error?: { message?: string }
}
interface InlineResponse {
  response?: GeminiResponse
  error?: { message?: string }
  metadata?: { key?: string }
}

/** Accepts the documented shapes of a finished batch (they moved between API revisions). */
export function batchResponses(s: BatchStatus): InlineResponse[] {
  const r = s.response?.inlinedResponses
  if (Array.isArray(r)) return r
  return r?.inlinedResponses ?? s.metadata?.output?.inlinedResponses?.inlinedResponses ?? []
}

export function batchState(s: BatchStatus): "running" | "succeeded" | "failed" {
  const st = s.metadata?.state ?? ""
  if (/SUCCEEDED/.test(st) || (s.done && !s.error)) return "succeeded"
  if (/FAILED|CANCELLED|EXPIRED/.test(st) || s.error) return "failed"
  return "running"
}

export async function collectBatches(settings: AgentSettingsView, budget: Budget, opts: { fetchFn?: typeof fetch; log?: (m: string) => void } = {}): Promise<{ proposed: number; blocked: number }> {
  // Imported here to avoid a module cycle (runner → batch → runner).
  const { loadAgentPages, verifyDrafts, writeResults } = await import("./runner")
  const fetchFn = opts.fetchFn ?? fetch
  const key = cred("GEMINI_API_KEY")
  const jobs = await prisma.seoAgentBatchJob.findMany({ where: { status: "SUBMITTED" }, orderBy: { submittedAt: "asc" }, take: 5 })
  let proposed = 0
  let blocked = 0
  for (const job of jobs) {
    const requeue = async (status: string, error: string) => {
      await prisma.$transaction([
        prisma.seoAgentBatchJob.update({ where: { id: job.id }, data: { status, error, collectedAt: new Date() } }),
        prisma.seoAgentTask.updateMany({ where: { id: { in: job.taskIds }, status: "BATCHED" }, data: { status: "QUEUED" } }),
      ])
      opts.log?.(`${job.name}: ${error}`)
    }
    if (!key) break
    const res = await fetchFn(`${API}/${job.name}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(30_000) }).catch(logAndReturn("seo-agent/batch", null))
    const status = (await res?.json().catch(() => null)) as BatchStatus | null
    if (!res?.ok || !status) continue
    const state = batchState(status)
    if (state === "running") {
      if (Date.now() - job.submittedAt.getTime() > EXPIRE_MS) await requeue("EXPIRED", "Batch did not finish in 48 h; tasks requeued")
      continue
    }
    if (state === "failed") {
      await requeue("FAILED", status.error?.message ?? "Batch failed")
      continue
    }
    const agent = job.agent as AgentId
    const tasks = await prisma.seoAgentTask.findMany({ where: { id: { in: job.taskIds }, status: "BATCHED" }, select: { id: true, entityType: true, entityId: true, agent: true } })
    const pages = await loadAgentPages(tasks as Parameters<typeof loadAgentPages>[0])
    const responses = new Map(batchResponses(status).map((r, i) => [r.metadata?.key ?? `c${i}`, r]))
    const drafts: Draft[] = []
    for (const c of job.chunks as { key: string; taskIds: string[] }[]) {
      const group = pages.filter((p) => c.taskIds.includes(p.taskId))
      if (!group.length) continue
      const r = responses.get(c.key)
      try {
        if (!r?.response) throw new Error(r?.error?.message ?? "No response for this chunk")
        const parsed = parseGeminiResponse(r.response)
        const usage = { tokensIn: Math.round(parsed.usage.tokensIn * BATCH_PRICE_FACTOR), tokensOut: Math.round(parsed.usage.tokensOut * BATCH_PRICE_FACTOR), calls: 1 }
        budget.record(usage)
        drafts.push(...DRAFTS[agent]!(group, parsed.json, usage, `${agentModel(settings.draftModel)} (batch)`))
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        drafts.push(...group.map((p) => ({ taskId: p.taskId, change: {}, before: { view: {} }, usage: { tokensIn: 0, tokensOut: 0, calls: 0 }, error: msg })))
      }
    }
    const verified = await verifyDrafts(agent, pages, drafts, settings, budget, fetchFn)
    const claimed = tasks.map((t) => ({ ...t, agent: t.agent as AgentId })) as Parameters<typeof writeResults>[1]
    const w = await writeResults(null, claimed, pages, drafts, verified, settings)
    proposed += w.proposed
    blocked += w.blocked
    await prisma.seoAgentBatchJob.update({ where: { id: job.id }, data: { status: "COLLECTED", collectedAt: new Date() } })
    opts.log?.(`${job.name}: ${w.proposed} proposal(s), ${w.blocked} blocked`)
  }
  return { proposed, blocked }
}
