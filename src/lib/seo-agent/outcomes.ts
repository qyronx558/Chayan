import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { cred } from "@/lib/seo/credentials"
import { siteBase } from "@/lib/seo/indexnow"
import { revertProposal, metricsOf } from "./apply"
import { AGENTS } from "./registry"
import { recordAgentState, type AgentSettingsView } from "./settings"
import type { AgentId, Eligibility, EligibilityRules } from "./types"
import { logAndReturn } from "@/lib/log-fallback"

/**
 * Learning loop. After `measureDays`, every applied change is judged against its
 * baseline (Search Console first, on-site traffic when Google has too little data).
 * Autopilot is earned per agent from human decisions and real outcomes, and is
 * taken away automatically when an agent stops earning it.
 */

export type OutcomeLabel = "improved" | "neutral" | "regressed"

type Metrics = Record<string, number | null | string>

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0)

/** Pure judgement of one change. */
export function judgeOutcome(before: Metrics, after: Metrics): { label: OutcomeLabel; detail: Record<string, number> } {
  const impr = Math.max(num(before.gscImpressions), num(after.gscImpressions))
  if (impr >= 50) {
    const clicks0 = num(before.gscClicks)
    const clicks1 = num(after.gscClicks)
    const pos0 = num(before.gscPosition) || 100
    const pos1 = num(after.gscPosition) || 100
    const clickLift = (clicks1 - clicks0) / Math.max(5, clicks0)
    const posGain = pos0 - pos1
    const detail = { clicksBefore: clicks0, clicksAfter: clicks1, clickLift, positionBefore: pos0, positionAfter: pos1 }
    if (clickLift >= 0.1 || (posGain >= 1 && clickLift > -0.05)) return { label: "improved", detail }
    if (clickLift <= -0.2 && posGain <= -1.5) return { label: "regressed", detail }
    return { label: "neutral", detail }
  }
  const v0 = num(before.searchVisits7d) + num(before.aiVisits7d)
  const v1 = num(after.searchVisits7d) + num(after.aiVisits7d)
  const lift = (v1 - v0) / Math.max(5, v0)
  const detail = { visitsBefore: v0, visitsAfter: v1, visitLift: lift }
  if (lift >= 0.15) return { label: "improved", detail }
  if (lift <= -0.3 && v0 >= 10) return { label: "regressed", detail }
  return { label: "neutral", detail }
}

export function eligibilityFrom(stats: { decided: number; approved: number; humanReverts: number; improved: number; regressed: number }, rules: EligibilityRules, autopilotAllowed: boolean): Eligibility {
  const approvalRate = stats.decided ? stats.approved / stats.decided : 0
  const missing: string[] = []
  if (!autopilotAllowed) missing.push("This agent always needs a human")
  if (stats.decided < rules.minDecided) missing.push(`${rules.minDecided - stats.decided} more reviewed proposals`)
  if (approvalRate < rules.minApprovalRate) missing.push(`approval rate ${Math.round(approvalRate * 100)}% (needs ${Math.round(rules.minApprovalRate * 100)}%)`)
  if (stats.humanReverts > 0) missing.push(`${stats.humanReverts} change(s) reverted by a human in the last ${rules.revertWindowDays} days`)
  if (stats.regressed > stats.improved) missing.push("more changes lost traffic than gained it")
  const progress = autopilotAllowed ? Math.min(1, stats.decided / rules.minDecided) * Math.min(1, approvalRate / rules.minApprovalRate || 0) * (stats.humanReverts ? 0.5 : 1) : 0
  return { eligible: autopilotAllowed && missing.length === 0, ...stats, approvalRate, missing, progress: Math.round(progress * 100) / 100 }
}

export async function computeEligibility(rules: EligibilityRules): Promise<Record<AgentId, Eligibility>> {
  const rows = await prisma.$queryRawUnsafe<{ agent: string; decided: number; approved: number; human_reverts: number; improved: number; regressed: number }[]>(
    `SELECT "agent",
       -- Human decisions, plus autopilot changes (kept = approved, reverted by a human = rejected),
       -- so an agent on autopilot keeps (or loses) its record as it works.
       COUNT(*) FILTER (WHERE ("autoApplied" = false AND "decidedById" IS NOT NULL AND "status" IN ('APPLIED', 'REVERTED', 'REJECTED'))
                           OR ("autoApplied" = true AND "status" IN ('APPLIED', 'REVERTED')))::int AS decided,
       COUNT(*) FILTER (WHERE ("autoApplied" = false AND "decidedById" IS NOT NULL AND "status" IN ('APPLIED', 'REVERTED'))
                           OR ("autoApplied" = true AND ("status" = 'APPLIED' OR ("status" = 'REVERTED' AND "revertedById" IS NULL))))::int AS approved,
       COUNT(*) FILTER (WHERE "status" = 'REVERTED' AND "revertedById" IS NOT NULL AND "revertedAt" > now() - make_interval(days => $1::int))::int AS human_reverts,
       COUNT(*) FILTER (WHERE "outcomeLabel" = 'improved')::int AS improved,
       COUNT(*) FILTER (WHERE "outcomeLabel" = 'regressed')::int AS regressed
     FROM "SeoAgentProposal"
     WHERE "createdAt" > now() - interval '120 days'
     GROUP BY "agent"`,
    rules.revertWindowDays
  )
  const by = new Map(rows.map((r) => [r.agent, r]))
  return Object.fromEntries(
    AGENTS.map((a) => {
      const r = by.get(a.id)
      return [a.id, eligibilityFrom({ decided: r?.decided ?? 0, approved: r?.approved ?? 0, humanReverts: r?.human_reverts ?? 0, improved: r?.improved ?? 0, regressed: r?.regressed ?? 0 }, rules, a.autopilotAllowed)]
    })
  ) as Record<AgentId, Eligibility>
}

export async function notifyAdmins(text: string): Promise<boolean> {
  const token = cred("TELEGRAM_BOT_TOKEN")
  const chat = cred("TELEGRAM_CHAT_ID")
  if (!token || !chat) return false
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: `SEO autopilot · ${text}\n${siteBase()}/admin/seo`.slice(0, 4000) }),
    signal: AbortSignal.timeout(10_000),
  }).catch(logAndReturn("seo-agent/outcomes", null))
  return !!res?.ok
}

/** Measures changes old enough, reverts regressions if allowed, and pauses agents that lost autopilot. */
export async function runOutcomes(settings: AgentSettingsView, log: (m: string) => void = () => {}) {
  const cutoff = new Date(Date.now() - settings.measureDays * 86_400_000)
  const due = await prisma.seoAgentProposal.findMany({
    where: { status: "APPLIED", outcomeAt: null, appliedAt: { lt: cutoff } },
    select: { id: true, entityType: true, entityId: true, baseline: true, path: true },
    take: 500,
  })
  const pages = due.length
    ? await prisma.seoPage.findMany({ where: { OR: due.map((d) => ({ entityType: d.entityType, entityId: d.entityId })) } })
    : []
  const pageBy = new Map(pages.map((p) => [`${p.entityType}:${p.entityId}`, p]))
  const counts = { improved: 0, neutral: 0, regressed: 0, reverted: 0 }
  const now = new Date()
  for (const d of due) {
    const now_ = metricsOf(pageBy.get(`${d.entityType}:${d.entityId}`) ?? null)
    const j = judgeOutcome((d.baseline as Metrics | null) ?? {}, now_)
    counts[j.label]++
    await prisma.seoAgentProposal.update({ where: { id: d.id }, data: { outcomeLabel: j.label, outcomeAt: now, outcome: { ...now_, ...j.detail } as Prisma.InputJsonValue } })
    if (j.label === "regressed" && settings.autoRevert) {
      await revertProposal(d.id, null, "Auto-reverted: traffic fell after the change").then(() => counts.reverted++, (e) => log(`revert ${d.path}: ${e instanceof Error ? e.message : e}`))
    }
  }

  // Autopilot is a privilege: agents that no longer qualify drop back to "propose".
  const elig = await computeEligibility(settings.eligibility)
  const paused: AgentId[] = []
  const modes = { ...settings.modes }
  for (const a of AGENTS) {
    if (modes[a.id] === "autopilot" && !elig[a.id].eligible) {
      modes[a.id] = "propose"
      paused.push(a.id)
    }
  }
  await recordAgentState({ lastOutcomeAt: now, ...(paused.length ? { modes } : {}) })
  if (paused.length) {
    const why = paused.map((id) => `${AGENTS.find((a) => a.id === id)?.label}: ${elig[id].missing.join("; ")}`).join("\n")
    log(`autopilot paused for ${paused.join(", ")}`)
    await notifyAdmins(`Autopilot switched back to "propose" for:\n${why}`)
  }
  return { measured: due.length, ...counts, paused }
}
