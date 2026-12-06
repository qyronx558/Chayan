import { NextRequest, NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { seoError, seoGuard } from "@/lib/seo/api"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { AGENT_IDS, PROPOSAL_STATUSES, type CheckResult } from "@/lib/seo-agent/types"

export const dynamic = "force-dynamic"

const SORTS = {
  newest: [{ createdAt: "desc" }],
  oldest: [{ createdAt: "asc" }],
  applied: [{ appliedAt: "desc" }],
} as const

/**
 * Review inbox list (lean rows; the detail pane loads one proposal at a time).
 * Filters: status (comma list), agent, type, risk, q, gain (min score gain), checks (clean | warn | fail).
 */
export async function GET(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const sp = req.nextUrl.searchParams
  const statuses = (sp.get("status") ?? "PENDING").split(",").filter((s) => (PROPOSAL_STATUSES as readonly string[]).includes(s))
  const agents = (sp.get("agent") ?? "").split(",").filter((s) => (AGENT_IDS as readonly string[]).includes(s))
  const types = (sp.get("type") ?? "").split(",").filter((s) => (SEO_ENTITY_TYPES as readonly string[]).includes(s))
  const risks = (sp.get("risk") ?? "").split(",").filter((s) => ["low", "medium", "high"].includes(s))
  const q = sp.get("q")?.trim()
  const gain = Number(sp.get("gain")) || 0
  const checks = sp.get("checks")
  const auto = sp.get("auto")
  const outcome = sp.get("outcome")
  // One page: entity=TYPE:ID (the page editor's autopilot panel).
  const [entityType, entityId] = (sp.get("entity") ?? "").split(":")
  const limit = Math.min(500, Math.max(10, Number(sp.get("limit")) || 200))
  const offset = Math.max(0, Number(sp.get("offset")) || 0)
  const sort = (sp.get("sort") ?? "newest") as keyof typeof SORTS | "gain"
  const where: Prisma.SeoAgentProposalWhereInput = {
    ...(statuses.length ? { status: { in: statuses } } : {}),
    ...(agents.length ? { agent: { in: agents } } : {}),
    ...(types.length ? { entityType: { in: types } } : {}),
    ...(risks.length ? { risk: { in: risks } } : {}),
    ...(auto === "true" ? { autoApplied: true } : auto === "false" ? { autoApplied: false } : {}),
    ...(outcome === "measuring" ? { status: "APPLIED", outcomeAt: null } : outcome ? { outcomeLabel: outcome } : {}),
    ...(entityType && entityId && (SEO_ENTITY_TYPES as readonly string[]).includes(entityType) ? { entityType, entityId } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { path: { contains: q, mode: "insensitive" } }] } : {}),
  }
  try {
    const [total, rows, facets] = await Promise.all([
      prisma.seoAgentProposal.count({ where }),
      prisma.seoAgentProposal.findMany({
        where,
        orderBy: sort === "gain" ? [{ seoAfter: "desc" }, { createdAt: "desc" }] : [...(SORTS[sort as keyof typeof SORTS] ?? SORTS.newest)],
        skip: offset,
        take: limit,
        select: {
          id: true, agent: true, entityType: true, entityId: true, path: true, title: true, status: true, risk: true, fields: true,
          seoBefore: true, seoAfter: true, aiBefore: true, aiAfter: true, checks: true, autoApplied: true, appliedAt: true, decidedAt: true,
          outcomeLabel: true, outcomeAt: true, costMicros: true, createdAt: true, rejectReason: true,
        },
      }),
      prisma.seoAgentProposal.groupBy({ by: ["status"], _count: { _all: true } }),
    ])
    let items = rows.map(({ checks: c, ...r }) => {
      const list = (c as unknown as CheckResult[]) ?? []
      return { ...r, gain: Math.max(r.seoAfter - r.seoBefore, r.aiAfter - r.aiBefore), fails: list.filter((x) => x.status === "fail").length, warns: list.filter((x) => x.status === "warn").length }
    })
    if (gain > 0) items = items.filter((i) => i.gain >= gain)
    if (checks === "clean") items = items.filter((i) => !i.fails && !i.warns)
    else if (checks === "warn") items = items.filter((i) => i.warns > 0 && !i.fails)
    else if (checks === "fail") items = items.filter((i) => i.fails > 0)
    if (sort === "gain") items.sort((a, b) => b.gain - a.gain)
    return NextResponse.json({ success: true, total, items, counts: Object.fromEntries(facets.map((f) => [f.status, f._count._all])) })
  } catch (e) {
    return seoError(e)
  }
}
