import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { seoError, seoGuard } from "@/lib/seo/api"
import { trafficSources } from "@/lib/seo/insights"
import { AI_CRAWLERS } from "@/lib/seo/referrers"
import { getSeoSettings } from "@/lib/seo/settings"
import { availableEngines, shareOfVoice } from "@/lib/seo/visibility"

export const dynamic = "force-dynamic"

/** AI search tab: AI referral traffic, crawler rules, visibility / share of voice, AI-readiness worst pages. */
export async function GET(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const days = Math.min(90, Math.max(7, Number(req.nextUrl.searchParams.get("days") ?? 28) || 28))
  try {
    const settings = await getSeoSettings()
    const [traffic, sov, recent, keywords, lowAi, readiness] = await Promise.all([
      trafficSources(days),
      shareOfVoice(30, settings.competitors),
      prisma.aiVisibilityCheck.findMany({ orderBy: { createdAt: "desc" }, take: 40, select: { id: true, keyword: true, engine: true, cited: true, position: true, citedUrl: true, sources: true, error: true, createdAt: true } }),
      prisma.seoKeyword.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.seoPage.findMany({
        where: { live: true, noindex: false },
        orderBy: [{ aiScore: "asc" }, { views7d: "desc" }],
        take: 15,
        select: { entityType: true, entityId: true, path: true, title: true, aiScore: true, views7d: true },
      }),
      prisma.seoPage.groupBy({ by: ["entityType"], where: { live: true }, _avg: { aiScore: true }, _count: { _all: true } }),
    ])
    return NextResponse.json({
      success: true,
      days,
      traffic,
      shareOfVoice: sov,
      recent,
      keywords,
      lowAi,
      readiness: readiness.map((r) => ({ type: r.entityType, avgAi: Math.round(r._avg.aiScore ?? 0), pages: r._count._all })),
      crawlers: AI_CRAWLERS.map((c) => ({ ...c, allowed: settings.aiBots[c.name] !== false })),
      engines: availableEngines(),
      visibilityEnabled: settings.visibilityEnabled,
      llmsAuto: settings.llmsAuto,
    })
  } catch (e) {
    return seoError(e)
  }
}
