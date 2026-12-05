import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { seoError, seoGuard } from "@/lib/seo/api"
import { gscConfigured } from "@/lib/seo/gsc"
import { cannibalization, quickWins, vitalsByTemplate } from "@/lib/seo/insights"
import { getSeoSettings } from "@/lib/seo/settings"

export const dynamic = "force-dynamic"

/** Search tab: Search Console summary, top queries, quick wins, cannibalization, index coverage, Core Web Vitals. */
export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const settings = await getSeoSettings()
    const [topQueries, wins, cannibal, vitals, coverage, notIndexed] = await Promise.all([
      prisma.$queryRawUnsafe<{ query: string; clicks: number; impressions: number; position: number }[]>(
        `SELECT "query", sum("clicks")::int AS clicks, sum("impressions")::int AS impressions,
           (sum("position" * "impressions") / NULLIF(sum("impressions"), 0))::float8 AS position
         FROM "SeoQuery" GROUP BY 1 ORDER BY clicks DESC, impressions DESC LIMIT 40`
      ),
      quickWins(),
      cannibalization(),
      vitalsByTemplate(),
      prisma.seoPage.groupBy({ by: ["indexStatus"], where: { live: true, indexStatus: { not: null } }, _count: { _all: true } }),
      prisma.seoPage.findMany({
        where: { live: true, noindex: false, indexStatus: { not: null }, NOT: { indexStatus: { contains: "indexed", mode: "insensitive" } } },
        orderBy: { views7d: "desc" },
        take: 20,
        select: { entityType: true, entityId: true, path: true, title: true, indexStatus: true, indexCheckedAt: true },
      }),
    ])
    return NextResponse.json({
      success: true,
      gscConfigured: gscConfigured(),
      lastGscAt: settings.lastGscAt,
      summary: settings.gscSummary,
      topQueries,
      quickWins: wins,
      cannibalization: cannibal,
      vitals,
      coverage: coverage.map((c) => ({ status: c.indexStatus, pages: c._count._all })),
      notIndexed,
    })
  } catch (e) {
    return seoError(e)
  }
}
