import { randomUUID } from "node:crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { loadSeoCredentials } from "@/lib/seo/credentials"
import { buildDoc, loadBases, type Override } from "@/lib/seo/entities"
import { getSeoSettings } from "@/lib/seo/settings"
import type { SeoDoc, SeoEntityType } from "@/lib/seo/types"
import { runAnswer } from "./agents/answer"
import { loadBodyContent, runBody } from "./agents/body"
import type { AgentPage, AgentRunner, Draft } from "./agents/common"
import { loadSuccessors, runFreshness } from "./agents/freshness"
import { loadLinkCandidates, runLinks } from "./agents/links"
import { runMeta } from "./agents/meta"
import { applyProposal } from "./apply"
import { collectBatches, submitBatches } from "./batch"
import { Budget, costMicros, monthStart } from "./budget"
import { sourceFingerprint } from "./hash"
import { llmConfigured } from "./llm"
import { computeEligibility, runOutcomes } from "./outcomes"
import { claimTasks, type ClaimedTask } from "./queue"
import { AGENT_BY_ID, AGENTS } from "./registry"
import { getAgentSettings, type AgentSettingsView } from "./settings"
import { flushRevalidations } from "./revalidate"
import { runTriage } from "./triage"
import type { AgentId, CheckResult, CriticVerdict, Usage } from "./types"
import { criticCheck, runCritic } from "./verify/critic"
import { riskOf, verifyDraft } from "./verify/index"
import { checkUnique, nearDuplicates } from "./verify/similarity"
import { logAndReturn } from "@/lib/log-fallback"

/**
 * One autopilot run. Built for the Neon free plan (docs/neon-compute-budget.md):
 *   1. one DB burst: settings, triage, claim, load every page the run needs
 *   2. all LLM work with the database idle (it can suspend)
 *   3. one DB burst: proposals, task states, autopilot applies, outcomes, run record
 */

export const RUNNERS: Record<AgentId, AgentRunner> = { meta: runMeta, answer: runAnswer, links: runLinks, freshness: runFreshness, body: runBody }

export interface RunOptions {
  trigger: "schedule" | "manual" | "inline" | "dry"
  shard?: { index: number; count: number } | null
  maxTasks?: number
  agents?: AgentId[]
  githubRunId?: string | null
  fetchFn?: typeof fetch
  log?: (m: string) => void
}

export interface DraftPreview {
  agent: AgentId
  path: string
  title: string
  passed: boolean
  checks: CheckResult[]
  seo: [number, number]
  ai: [number, number]
  draft: string
  skip?: string
  error?: string
}

export interface RunSummary {
  ok: boolean
  skipped?: string
  runId?: string
  triaged: number
  claimed: number
  proposed: number
  blocked: number
  applied: number
  failed: number
  usage: Usage
  costInr: number
  budgetStop: string | null
  previews?: DraftPreview[]
  outcomes?: unknown
}

const EMPTY: Omit<RunSummary, "ok"> = { triaged: 0, claimed: 0, proposed: 0, blocked: 0, applied: 0, failed: 0, usage: { tokensIn: 0, tokensOut: 0, calls: 0 }, costInr: 0, budgetStop: null }

/** Loads every page the claimed tasks need, a few queries per type. */
export async function loadAgentPages(tasks: ClaimedTask[]): Promise<AgentPage[]> {
  if (!tasks.length) return []
  const settings = await getSeoSettings()
  const refs = [...new Map(tasks.map((t) => [`${t.entityType}:${t.entityId}`, { entityType: t.entityType, entityId: t.entityId }])).values()]
  const rows = await prisma.seoPage.findMany({
    where: { OR: refs },
    select: { entityType: true, entityId: true, metaTitle: true, metaDescription: true, focusKeyword: true, tldr: true, faq: true, noindex: true, relatedLinks: true },
  })
  const rowBy = new Map(rows.map((r) => [`${r.entityType}:${r.entityId}`, r]))
  const docs = new Map<string, SeoDoc>()
  const byType = new Map<SeoEntityType, string[]>()
  for (const r of refs) byType.set(r.entityType, [...(byType.get(r.entityType) ?? []), r.entityId])
  for (const [type, ids] of byType) {
    for await (const batch of loadBases(type, { ids, limit: ids.length })) {
      for (const b of batch) {
        const row = rowBy.get(`${type}:${b.id}`)
        const override: Override | undefined = row ? { metaTitle: row.metaTitle, metaDescription: row.metaDescription, focusKeyword: row.focusKeyword, noindex: row.noindex, tldr: row.tldr, faq: row.faq } : undefined
        docs.set(`${type}:${b.id}`, buildDoc(b, override, settings.templates))
      }
    }
  }
  const of = (agent: AgentId) => tasks.filter((t) => t.agent === agent)
  const [links, successors, bodies] = await Promise.all([
    of("links").length ? loadLinkCandidates(of("links")) : new Map(),
    of("freshness").length ? loadSuccessors(of("freshness")) : new Map(),
    of("body").length ? loadBodyContent(of("body")) : new Map(),
  ])
  const pages: AgentPage[] = []
  for (const t of tasks) {
    const key = `${t.entityType}:${t.entityId}`
    const doc = docs.get(key)
    if (!doc) continue
    const row = rowBy.get(key)
    const overrides = {
      metaTitle: row?.metaTitle ?? null,
      metaDescription: row?.metaDescription ?? null,
      focusKeyword: row?.focusKeyword ?? null,
      tldr: row?.tldr ?? null,
      faq: row?.faq ?? null,
      noindex: row?.noindex ?? false,
      relatedLinks: row?.relatedLinks ?? null,
    }
    const content = t.agent === "body" ? bodies.get(t.entityId) : undefined
    pages.push({
      taskId: t.id,
      entityType: t.entityType,
      entityId: t.entityId,
      doc,
      overrides,
      content,
      linkCandidates: t.agent === "links" ? links.get(t.entityId) ?? [] : undefined,
      successor: t.agent === "freshness" ? successors.get(t.entityId) ?? null : undefined,
      sourceHash: sourceFingerprint(t.agent, doc, overrides, content),
    })
  }
  return pages
}

interface Verified {
  page: AgentPage
  draft: Draft
  agent: AgentId
  checks: CheckResult[]
  passed: boolean
  seo: [number, number]
  ai: [number, number]
  text: string
  critic?: CriticVerdict
}

/** Deterministic gates, batch duplicate check and (budget allowing) the critic, for one agent's drafts. */
export async function verifyDrafts(agent: AgentId, pages: AgentPage[], drafts: Draft[], settings: AgentSettingsView, budget: Budget, fetchFn?: typeof fetch): Promise<Verified[]> {
  const pageBy = new Map(pages.map((p) => [p.taskId, p]))
  const out: Verified[] = []
  for (const d of drafts) {
    const page = pageBy.get(d.taskId)
    if (!page || d.error || d.skip) continue
    const v = verifyDraft({ agent, doc: page.doc, change: d.change, beforeContent: page.content, bannedExtra: settings.bannedPhrases, maxKeywordDensity: settings.maxKeywordDensity })
    out.push({ page, draft: d, agent, checks: v.checks, passed: v.passed, seo: [v.seoBefore, v.seoAfter], ai: [v.aiBefore, v.aiAfter], text: v.draftText })
  }
  // Scaled-content guard across the batch (LLM agents only; link lists are meant to look alike).
  if (AGENT_BY_ID[agent].usesLlm) {
    const dup = nearDuplicates(out.map((x) => x.text))
    out.forEach((x, i) => {
      const c = checkUnique(dup[i], dup[i] >= 0 ? out[dup[i]].page.doc.title : undefined)
      x.checks.push(c)
      if (c.status === "fail") x.passed = false
    })
  }
  // The critic only sees drafts that survived every deterministic gate.
  const wantsCritic = AGENT_BY_ID[agent].usesLlm && (settings.criticMode === "all" || (settings.criticMode === "body" && agent === "body"))
  if (wantsCritic) {
    const items = out.filter((x) => x.passed).map((x) => ({ id: x.draft.taskId, doc: x.page.doc, draft: x.text }))
    if (items.length) {
      let verdicts = new Map<string, CriticVerdict>()
      let stopped: string | null = null
      try {
        verdicts = (await runCritic(items, budget, { model: settings.criticModel, groqFallback: settings.groqFallback, fetchFn })).verdicts
      } catch (e) {
        stopped = e instanceof Error ? e.message : String(e)
      }
      for (const x of out.filter((y) => y.passed)) {
        const v = verdicts.get(x.draft.taskId)
        // No verdict because the budget ran out: a human must review it (warn blocks autopilot).
        const c = v ? criticCheck(v) : stopped ? ({ id: "critic", label: "AI reviewer", status: "warn", detail: `Not reviewed: ${stopped}` } as CheckResult) : criticCheck(undefined)
        x.critic = v
        x.checks.push(c)
        if (c.status === "fail") x.passed = false
      }
    }
  }
  return out
}

export async function runAutopilot(opts: RunOptions): Promise<RunSummary> {
  const log = opts.log ?? (() => {})
  const steps: { at: string; step: string; message: string }[] = []
  const step = (name: string, message: string) => {
    steps.push({ at: new Date().toISOString(), step: name, message: message.slice(0, 400) })
    log(`[${name}] ${message}`)
  }
  const dry = opts.trigger === "dry"
  await loadSeoCredentials()
  const settings = await getAgentSettings()
  if (!settings.migrated) return { ok: false, skipped: "Autopilot tables are missing - run prisma migrate deploy", ...EMPTY }
  if (!settings.enabled && !dry) return { ok: true, skipped: "Autopilot is switched off (kill switch)", ...EMPTY }
  if (opts.trigger === "schedule" && !settings.scheduleEnabled) return { ok: true, skipped: "Scheduled runs are off", ...EMPTY }

  // ── Burst 1: budget, triage, claim, load ──
  const spent = await prisma.seoAgentRun.aggregate({ where: { startedAt: { gte: monthStart() } }, _sum: { costMicros: true } })
  const budget = new Budget(settings, settings, spent._sum.costMicros ?? 0)
  const run = await prisma.seoAgentRun.create({
    data: { trigger: opts.trigger, shard: opts.shard ? `${opts.shard.index + 1}/${opts.shard.count}` : null, githubRunId: opts.githubRunId ?? null },
  })
  const summary: RunSummary = { ok: true, runId: run.id, ...EMPTY, usage: budget.usage }
  try {
    if (settings.batchMode && !dry) {
      const c = await collectBatches(settings, budget, { fetchFn: opts.fetchFn, log: (m) => step("batch", m) })
      summary.proposed += c.proposed
      summary.blocked += c.blocked
    }
    if (!opts.shard || opts.shard.index === 0) {
      const t = await runTriage(settings, { agents: opts.agents })
      summary.triaged = Object.values(t.queued).reduce((s, n) => s + n, 0)
      step("triage", `queued ${summary.triaged} new task(s)${t.released ? `, released ${t.released} stuck` : ""}`)
    }
    const agents = AGENTS.filter((a) => settings.modes[a.id] !== "off" && (!opts.agents || opts.agents.includes(a.id)))
      .filter((a) => !a.usesLlm || llmConfigured())
      .map((a) => a.id)
    const limit = Math.min(opts.maxTasks ?? settings.maxTasksPerRun, settings.maxTasksPerRun)
    const claimed = dry ? await peekTasks(agents, settings.entityTypes, limit) : await claimTasks(run.id, { agents, types: settings.entityTypes, limit, shard: opts.shard })
    summary.claimed = claimed.length
    step("claim", `${claimed.length} task(s) for ${agents.join(", ") || "no agent"}`)
    const pages = await loadAgentPages(claimed)

    // ── LLM phase: no database calls from here until the write phase ──
    const results: Verified[] = []
    const allDrafts: Draft[] = []
    const batched: { agent: AgentId; pages: AgentPage[] }[] = []
    for (const agent of agents) {
      const mine = pages.filter((p) => claimed.find((c) => c.id === p.taskId)?.agent === agent)
      if (!mine.length) continue
      if (settings.batchMode && !dry && (agent === "meta" || agent === "answer")) {
        batched.push({ agent, pages: mine })
        continue
      }
      const drafts = await RUNNERS[agent](mine, { budget, settings, fetchFn: opts.fetchFn, log: (m) => step(agent, m) })
      allDrafts.push(...drafts)
      const verified = await verifyDrafts(agent, mine, drafts, settings, budget, opts.fetchFn)
      results.push(...verified)
      step(agent, `${drafts.length} draft(s), ${verified.filter((v) => v.passed).length} passed every check`)
    }
    if (budget.stopped) step("budget", budget.stopped)
    summary.budgetStop = budget.stopped

    if (dry) {
      const pageBy = new Map(pages.map((p) => [p.taskId, p]))
      summary.previews = [
        ...results.map((r) => ({ agent: r.agent, path: r.page.doc.path, title: r.page.doc.title, passed: r.passed, checks: r.checks, seo: r.seo, ai: r.ai, draft: r.text })),
        ...allDrafts
          .filter((d) => d.skip || d.error)
          .map((d) => {
            const p = pageBy.get(d.taskId)!
            return { agent: claimed.find((c) => c.id === d.taskId)!.agent, path: p.doc.path, title: p.doc.title, passed: false, checks: [], seo: [0, 0] as [number, number], ai: [0, 0] as [number, number], draft: "", skip: d.skip, error: d.error }
          }),
      ]
      summary.proposed = results.filter((r) => r.passed).length
      summary.blocked = results.filter((r) => !r.passed).length
      return summary
    }

    // ── Burst 2: write proposals and task states ──
    if (batched.length) {
      const n = await submitBatches(batched, settings, { fetchFn: opts.fetchFn, log: (m) => step("batch", m) })
      step("batch", `submitted ${n} page(s) to the Gemini Batch API`)
    }
    const written = await writeResults(run.id, claimed, pages, allDrafts, results, settings)
    summary.proposed += written.proposed
    summary.blocked += written.blocked
    summary.failed += written.failed

    // Autopilot applies: only agents that earned it, only drafts with every check "pass", within the daily cap.
    const auto = agents.filter((a) => settings.modes[a] === "autopilot" && AGENT_BY_ID[a].autopilotAllowed)
    if (auto.length && written.cleanIds.length) {
      const elig = await computeEligibility(settings.eligibility)
      const today = await prisma.seoAgentProposal.count({ where: { autoApplied: true, appliedAt: { gte: new Date(Date.now() - 86_400_000) } } })
      let room = Math.max(0, settings.maxAppliesPerDay - today)
      for (const c of written.cleanIds) {
        if (room <= 0) break
        if (!auto.includes(c.agent) || !elig[c.agent].eligible) continue
        const r = await applyProposal(c.id, { auto: true })
        if (r.ok) {
          summary.applied++
          room--
        } else step("apply", r.error)
      }
      step("autopilot", `applied ${summary.applied} change(s)${room <= 0 ? " (daily cap reached)" : ""}`)
    }

    if (opts.trigger === "schedule" && (!settings.lastOutcomeAt || Date.now() - settings.lastOutcomeAt.getTime() > 20 * 3600_000)) {
      summary.outcomes = await runOutcomes(settings, (m) => step("outcomes", m))
      step("outcomes", JSON.stringify(summary.outcomes))
    }
    const flushed = await flushRevalidations((m) => step("revalidate", m))
    if (flushed) step("revalidate", `refreshed ${flushed} page(s) on the live site`)
    return summary
  } catch (e) {
    summary.ok = false
    step("error", e instanceof Error ? e.message : String(e))
    // Release what this run held so the next one can take it.
    await prisma.seoAgentTask.updateMany({ where: { runId: run.id, status: "RUNNING" }, data: { status: "QUEUED" } }).catch(logAndReturn("seo-agent/runner", null))
    throw e
  } finally {
    summary.usage = { ...budget.usage }
    const cost = costMicros(budget.usage, settings)
    summary.costInr = cost / 1_000_000
    await prisma.seoAgentRun
      .update({
        where: { id: run.id },
        data: {
          status: summary.ok ? (budget.stopped ? "budget" : "done") : "failed",
          finishedAt: new Date(),
          triaged: summary.triaged,
          claimed: summary.claimed,
          proposed: summary.proposed,
          blocked: summary.blocked,
          applied: summary.applied,
          failed: summary.failed,
          llmCalls: budget.usage.calls,
          tokensIn: budget.usage.tokensIn,
          tokensOut: budget.usage.tokensOut,
          costMicros: cost,
          steps: steps.slice(-200) as unknown as Prisma.InputJsonValue,
          error: summary.ok ? null : ([...steps].reverse().find((s) => s.step === "error")?.message ?? null),
        },
      })
      .catch(logAndReturn("seo-agent/runner", null))
  }
}

/** Dry runs look at the top of the queue without taking it. */
async function peekTasks(agents: AgentId[], types: SeoEntityType[], limit: number): Promise<ClaimedTask[]> {
  if (!agents.length) return []
  const rows = await prisma.seoAgentTask.findMany({
    where: { status: "QUEUED", agent: { in: agents }, entityType: { in: types } },
    orderBy: [{ pinned: "desc" }, { priority: "desc" }],
    take: limit,
    select: { id: true, entityType: true, entityId: true, agent: true },
  })
  return rows as ClaimedTask[]
}

/** Persists one run's outcome in bulk. Returns the ids of proposals that passed every check cleanly. */
export async function writeResults(runId: string | null, claimed: ClaimedTask[], pages: AgentPage[], drafts: Draft[], results: Verified[], settings: AgentSettingsView) {
  const taskBy = new Map(claimed.map((c) => [c.id, c]))
  const verifiedBy = new Map(results.map((r) => [r.draft.taskId, r]))
  const proposals: Prisma.SeoAgentProposalCreateManyInput[] = []
  const cleanIds: { id: string; agent: AgentId }[] = []
  const status = { proposed: [] as string[], blocked: [] as string[], skipped: [] as { id: string; why: string }[], failed: [] as { id: string; why: string }[], retry: [] as string[] }
  const handled = new Set<string>()
  for (const d of drafts) {
    handled.add(d.taskId)
    const t = taskBy.get(d.taskId)
    if (!t) continue
    if (d.skip) {
      status.skipped.push({ id: d.taskId, why: d.skip })
      continue
    }
    if (d.error) {
      status.failed.push({ id: d.taskId, why: d.error })
      continue
    }
    const v = verifiedBy.get(d.taskId)
    if (!v) continue
    const id = randomUUID()
    const blocked = !v.passed
    proposals.push({
      id,
      taskId: d.taskId,
      agent: t.agent,
      entityType: t.entityType,
      entityId: t.entityId,
      path: v.page.doc.path,
      title: v.page.doc.title.slice(0, 500),
      status: blocked ? "BLOCKED" : "PENDING",
      before: d.before as unknown as Prisma.InputJsonValue,
      after: d.change as unknown as Prisma.InputJsonValue,
      fields: [...Object.keys(d.change.seo ?? {}), ...Object.keys(d.change.content ?? {})],
      seoBefore: v.seo[0],
      seoAfter: v.seo[1],
      aiBefore: v.ai[0],
      aiAfter: v.ai[1],
      checks: v.checks as unknown as Prisma.InputJsonValue,
      critic: v.critic ? (v.critic as unknown as Prisma.InputJsonValue) : undefined,
      risk: riskOf(t.agent, v.checks),
      sourceHash: v.page.sourceHash,
      model: d.model ?? null,
      promptVersion: AGENT_BY_ID[t.agent].promptVersion,
      tokensIn: d.usage.tokensIn,
      tokensOut: d.usage.tokensOut,
      costMicros: costMicros(d.usage, settings),
      runId,
    })
    ;(blocked ? status.blocked : status.proposed).push(d.taskId)
    if (!blocked && v.checks.every((c) => c.status === "pass")) cleanIds.push({ id, agent: t.agent })
  }
  // Claimed but never reached (budget stop, missing page): back to the queue.
  for (const c of claimed) if (!handled.has(c.id)) status.retry.push(c.id)
  const pageIds = new Set(pages.map((p) => p.taskId))
  const gone = status.retry.filter((id) => !pageIds.has(id))

  if (proposals.length) await prisma.seoAgentProposal.createMany({ data: proposals })
  const ops: Prisma.PrismaPromise<unknown>[] = []
  if (status.proposed.length) ops.push(prisma.seoAgentTask.updateMany({ where: { id: { in: status.proposed } }, data: { status: "PROPOSED" } }))
  if (status.blocked.length) ops.push(prisma.seoAgentTask.updateMany({ where: { id: { in: status.blocked } }, data: { status: "BLOCKED", openKey: null } }))
  for (const s of status.skipped) ops.push(prisma.seoAgentTask.update({ where: { id: s.id }, data: { status: "SKIPPED", openKey: null, error: s.why.slice(0, 300) } }))
  for (const f of status.failed) ops.push(prisma.seoAgentTask.update({ where: { id: f.id }, data: { status: "FAILED", openKey: null, error: f.why.slice(0, 300) } }))
  const retry = status.retry.filter((id) => !gone.includes(id))
  if (retry.length) ops.push(prisma.seoAgentTask.updateMany({ where: { id: { in: retry } }, data: { status: "QUEUED", attempts: { decrement: 1 } } }))
  if (gone.length) ops.push(prisma.seoAgentTask.updateMany({ where: { id: { in: gone } }, data: { status: "SKIPPED", openKey: null, error: "Page not found" } }))
  if (ops.length) await prisma.$transaction(ops)
  return { proposed: status.proposed.length, blocked: status.blocked.length, failed: status.failed.length, cleanIds }
}
