import { NextRequest, NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { seoError, seoGuard } from "@/lib/seo/api"
import { isSeoEntityType } from "@/lib/seo/types"

export const dynamic = "force-dynamic"

const SORTS: Record<string, Prisma.SeoPageOrderByWithRelationInput[]> = {
  views: [{ views7d: "desc" }],
  velocity: [{ velocity: "desc" }, { views24h: "desc" }],
  seo: [{ seoScore: "asc" }],
  "seo-desc": [{ seoScore: "desc" }],
  ai: [{ aiScore: "asc" }],
  "ai-desc": [{ aiScore: "desc" }],
  issues: [{ criticalCount: "desc" }, { issueCount: "desc" }],
  impressions: [{ gscImpressions: "desc" }],
  clicks: [{ gscClicks: "desc" }],
  position: [{ gscPosition: { sort: "asc", nulls: "last" } }],
  "ai-visits": [{ aiVisits7d: "desc" }],
  updated: [{ contentAt: { sort: "desc", nulls: "last" } }],
  stale: [{ contentAt: { sort: "asc", nulls: "last" } }],
}

/** Content inventory: one paged, filtered view over SeoPage (all content types). */
export async function GET(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const sp = req.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1)
  const pageSize = Math.min(100, Math.max(10, Number(sp.get("pageSize") ?? 25) || 25))
  const where: Prisma.SeoPageWhereInput = {}
  const type = sp.get("type")
  if (type && isSeoEntityType(type)) where.entityType = type
  const live = sp.get("live")
  if (live === "true" || live === null) where.live = true
  else if (live === "false") where.live = false
  const q = sp.get("q")?.trim()
  if (q) where.OR = [{ title: { contains: q, mode: "insensitive" } }, { path: { contains: q.toLowerCase() } }]
  const issue = sp.get("issue")
  if (issue) where.issues = { array_contains: [{ rule: issue }] }
  const severity = sp.get("severity")
  if (severity === "critical") where.criticalCount = { gt: 0 }
  const maxSeo = Number(sp.get("maxSeo"))
  if (Number.isFinite(maxSeo) && sp.get("maxSeo")) where.seoScore = { lte: maxSeo }
  const maxAi = Number(sp.get("maxAi"))
  if (Number.isFinite(maxAi) && sp.get("maxAi")) where.aiScore = { lte: maxAi }
  if (sp.get("overridden") === "true") where.overriddenAt = { not: null }
  if (sp.get("noindex") === "true") where.noindex = true
  const orderBy = SORTS[sp.get("sort") ?? "views"] ?? SORTS.views
  try {
    const [total, rows] = await Promise.all([
      prisma.seoPage.count({ where }),
      prisma.seoPage.findMany({
        where,
        orderBy: [...orderBy, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true, entityType: true, entityId: true, path: true, title: true, live: true, noindex: true, seoScore: true, aiScore: true,
          issueCount: true, criticalCount: true, issues: true, views24h: true, views7d: true, velocity: true, searchVisits7d: true,
          aiVisits7d: true, gscClicks: true, gscImpressions: true, gscPosition: true, indexStatus: true, contentAt: true,
          auditedAt: true, overriddenAt: true, lastPingedAt: true,
        },
      }),
    ])
    return NextResponse.json({ success: true, total, page, pageSize, rows })
  } catch (e) {
    return seoError(e)
  }
}
