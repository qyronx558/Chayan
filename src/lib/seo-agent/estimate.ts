import { prisma } from "@/lib/prisma"
import { costMicros, microsToInr } from "./budget"
import { AGENTS } from "./registry"
import type { AgentSettingsView } from "./settings"

/**
 * Cost estimate before a run: queued tasks × each agent's average tokens per page
 * (from its own history, or a conservative default until it has some).
 */

const DEFAULT_TOKENS: Record<string, [number, number]> = { meta: [700, 160], answer: [1500, 420], body: [4200, 3200], links: [0, 0], freshness: [0, 0] }

export async function estimateCost(settings: AgentSettingsView) {
  const [queued, history] = await Promise.all([
    prisma.seoAgentTask.groupBy({ by: ["agent"], where: { status: "QUEUED" }, _count: { _all: true } }),
    prisma.$queryRawUnsafe<{ agent: string; tin: number; tout: number; n: number }[]>(
      `SELECT "agent", AVG("tokensIn")::float8 AS tin, AVG("tokensOut")::float8 AS tout, COUNT(*)::int AS n
       FROM "SeoAgentProposal" WHERE "createdAt" > now() - interval '30 days' AND "tokensIn" > 0 GROUP BY "agent"`
    ),
  ])
  const criticFactor = (id: string) => (settings.criticMode === "all" || (settings.criticMode === "body" && id === "body") ? 1.5 : 1)
  let remaining = settings.maxTasksPerRun
  const agents = AGENTS.filter((a) => settings.modes[a.id] !== "off").map((a) => {
    const q = queued.find((x) => x.agent === a.id)?._count._all ?? 0
    const h = history.find((x) => x.agent === a.id)
    const [tin, tout] = h && h.n >= 5 ? [h.tin, h.tout] : DEFAULT_TOKENS[a.id]
    const perPage = costMicros({ tokensIn: tin * criticFactor(a.id), tokensOut: tout * criticFactor(a.id) }, settings) * (settings.batchMode && (a.id === "meta" || a.id === "answer") ? 0.5 : 1)
    const nextRun = Math.min(q, remaining)
    remaining = Math.max(0, remaining - nextRun)
    return { id: a.id, queued: q, nextRun, perPageInr: microsToInr(perPage), nextRunInr: microsToInr(perPage * nextRun), queueInr: microsToInr(perPage * q), fromHistory: !!(h && h.n >= 5) }
  })
  return {
    agents,
    nextRunInr: agents.reduce((s, a) => s + a.nextRunInr, 0),
    queueInr: agents.reduce((s, a) => s + a.queueInr, 0),
    // Four scheduled runs a day, all at the per-run cap.
    monthlyAtCapInr: agents.reduce((s, a) => s + a.perPageInr, 0) / Math.max(1, agents.length) * settings.maxTasksPerRun * 4 * 30,
  }
}
