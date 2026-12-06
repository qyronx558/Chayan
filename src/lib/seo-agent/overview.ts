import { prisma } from "@/lib/prisma"
import { dispatchConfig } from "@/lib/ingest/dispatch"
import { microsToInr, monthStart } from "./budget"
import { llmConfigured } from "./llm"
import { computeEligibility } from "./outcomes"
import { AGENTS } from "./registry"
import { getAgentSettings } from "./settings"

/** Everything Mission Control shows, in a handful of aggregate queries. */

export const AUTOPILOT_WORKFLOW = "seo-autopilot.yml"

/** Scheduled runs ride the 6-hourly feeds workflow (cron "20 *\/6 * * *", UTC). */
export function nextScheduledRun(now = new Date()): Date {
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  for (let day = 0; day < 2; day++) {
    for (const h of [0, 6, 12, 18]) {
      const t = new Date(base + day * 86_400_000 + h * 3600_000 + 20 * 60_000)
      if (t.getTime() > now.getTime()) return t
    }
  }
  return new Date(base + 86_400_000 + 20 * 60_000)
}

export async function autopilotOverview() {
  const settings = await getAgentSettings()
  if (!settings.migrated) return { migrated: false as const, settings }
  const since30 = new Date(Date.now() - 30 * 86_400_000)
  const [taskCounts, proposalCounts, perAgent, series, spend, lifts, elig, lastRun, activity, outcomes] = await Promise.all([
    prisma.seoAgentTask.groupBy({ by: ["agent", "status"], _count: { _all: true } }),
    prisma.seoAgentProposal.groupBy({ by: ["agent", "status"], _count: { _all: true } }),
    prisma.$queryRawUnsafe<{ agent: string; applied: number; proposed: number; tokens: number; cost: number; improved: number; neutral: number; regressed: number }[]>(
      `SELECT "agent",
         COUNT(*) FILTER (WHERE "status" = 'APPLIED' AND "appliedAt" > $1)::int AS applied,
         COUNT(*)::int AS proposed,
         COALESCE(SUM("tokensIn" + "tokensOut"), 0)::int AS tokens,
         COALESCE(SUM("costMicros"), 0)::float8 AS cost,
         COUNT(*) FILTER (WHERE "outcomeLabel" = 'improved')::int AS improved,
         COUNT(*) FILTER (WHERE "outcomeLabel" = 'neutral')::int AS neutral,
         COUNT(*) FILTER (WHERE "outcomeLabel" = 'regressed')::int AS regressed
       FROM "SeoAgentProposal" WHERE "createdAt" > $1 GROUP BY "agent"`,
      since30
    ),
    prisma.$queryRawUnsafe<{ agent: string; day: string; applied: number; proposed: number }[]>(
      `SELECT "agent", to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day,
         COUNT(*) FILTER (WHERE "status" = 'APPLIED')::int AS applied, COUNT(*)::int AS proposed
       FROM "SeoAgentProposal" WHERE "createdAt" > $1 GROUP BY 1, 2 ORDER BY 2`,
      since30
    ),
    prisma.seoAgentRun.aggregate({ where: { startedAt: { gte: monthStart() } }, _sum: { costMicros: true, tokensIn: true, tokensOut: true, llmCalls: true } }),
    prisma.$queryRawUnsafe<{ n: number; seo: number | null; ai: number | null; approved: number; rejected: number }[]>(
      `SELECT COUNT(*) FILTER (WHERE "status" = 'APPLIED')::int AS n,
         AVG("seoAfter" - "seoBefore") FILTER (WHERE "status" = 'APPLIED')::float8 AS seo,
         AVG("aiAfter" - "aiBefore") FILTER (WHERE "status" = 'APPLIED')::float8 AS ai,
         COUNT(*) FILTER (WHERE "status" IN ('APPLIED', 'REVERTED') AND "autoApplied" = false AND "decidedById" IS NOT NULL)::int AS approved,
         COUNT(*) FILTER (WHERE "status" = 'REJECTED')::int AS rejected
       FROM "SeoAgentProposal" WHERE "createdAt" > $1`,
      since30
    ),
    computeEligibility(settings.eligibility),
    prisma.seoAgentRun.findFirst({ orderBy: { startedAt: "desc" } }),
    prisma.seoAgentProposal.findMany({
      where: { updatedAt: { gt: since30 } },
      orderBy: { updatedAt: "desc" },
      take: 14,
      select: { id: true, agent: true, status: true, path: true, title: true, autoApplied: true, updatedAt: true, seoBefore: true, seoAfter: true, aiBefore: true, aiAfter: true, outcomeLabel: true },
    }),
    prisma.$queryRawUnsafe<{ clicks0: number; clicks1: number; measured: number; improved: number }[]>(
      `SELECT COALESCE(SUM(("baseline"->>'gscClicks')::float8), 0) AS clicks0, COALESCE(SUM(("outcome"->>'gscClicks')::float8), 0) AS clicks1,
         COUNT(*)::int AS measured, COUNT(*) FILTER (WHERE "outcomeLabel" = 'improved')::int AS improved
       FROM "SeoAgentProposal" WHERE "outcomeAt" IS NOT NULL`
    ),
  ])

  const count = (agent: string | null, statuses: string[]) => taskCounts.filter((t) => (!agent || t.agent === agent) && statuses.includes(t.status)).reduce((s, t) => s + t._count._all, 0)
  const pc = (s: string, agent?: string) => proposalCounts.filter((p) => p.status === s && (!agent || p.agent === agent)).reduce((n, p) => n + p._count._all, 0)
  const l = lifts[0]
  const o = outcomes[0]
  const decided = (l?.approved ?? 0) + (l?.rejected ?? 0)
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10))

  return {
    migrated: true as const,
    settings,
    llmConfigured: llmConfigured(),
    dispatchConfigured: !!dispatchConfig(),
    nextRunAt: settings.enabled && settings.scheduleEnabled ? nextScheduledRun().toISOString() : null,
    lastRun,
    kpis: {
      applied30d: l?.n ?? 0,
      seoLift: Math.round((l?.seo ?? 0) * 10) / 10,
      aiLift: Math.round((l?.ai ?? 0) * 10) / 10,
      approvalRate: decided ? (l?.approved ?? 0) / decided : null,
      clickLift: o && o.measured ? (o.clicks1 - o.clicks0) / Math.max(1, o.clicks0) : null,
      measured: o?.measured ?? 0,
      improved: o?.improved ?? 0,
      spentInr: microsToInr(spend._sum.costMicros ?? 0),
      budgetInr: settings.monthlyBudgetInr,
      tokensMonth: (spend._sum.tokensIn ?? 0) + (spend._sum.tokensOut ?? 0),
      callsMonth: spend._sum.llmCalls ?? 0,
      dailyApplied: days.map((d) => series.filter((s) => s.day === d).reduce((n, s) => n + s.applied, 0)),
    },
    pipeline: {
      queued: count(null, ["QUEUED"]),
      running: count(null, ["RUNNING", "BATCHED"]),
      pending: pc("PENDING"),
      blocked: pc("BLOCKED"),
      applied: pc("APPLIED"),
      rejected: pc("REJECTED"),
      reverted: pc("REVERTED"),
      measured: o?.measured ?? 0,
    },
    agents: AGENTS.map((a) => {
      const s = perAgent.find((x) => x.agent === a.id)
      return {
        id: a.id,
        mode: settings.modes[a.id],
        eligibility: elig[a.id],
        queued: count(a.id, ["QUEUED"]),
        pending: pc("PENDING", a.id),
        applied30d: s?.applied ?? 0,
        proposed30d: s?.proposed ?? 0,
        tokens30d: s?.tokens ?? 0,
        costInr30d: microsToInr(s?.cost ?? 0),
        outcomes: { improved: s?.improved ?? 0, neutral: s?.neutral ?? 0, regressed: s?.regressed ?? 0 },
        series: days.map((d) => {
          const r = series.find((x) => x.agent === a.id && x.day === d)
          return { day: d, applied: r?.applied ?? 0, proposed: r?.proposed ?? 0 }
        }),
      }
    }),
    activity,
  }
}

export type AutopilotOverview = Awaited<ReturnType<typeof autopilotOverview>>
