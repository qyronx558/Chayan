import { NextResponse } from "next/server"
import { seoError, seoGuard } from "@/lib/seo/api"
import { seoOverview } from "@/lib/seo/report"
import { getSeoSettings } from "@/lib/seo/settings"
import { gscConfigured } from "@/lib/seo/gsc"
import { geminiConfigured } from "@/lib/seo/ai"
import { availableEngines } from "@/lib/seo/visibility"

export const dynamic = "force-dynamic"

export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const settings = await getSeoSettings()
    if (!settings.migrated) return NextResponse.json({ success: true, migrated: false })
    const overview = await seoOverview()
    return NextResponse.json({
      success: true,
      migrated: true,
      overview,
      status: {
        lastScanAt: settings.lastScanAt,
        lastScanResult: settings.lastScanResult,
        lastPingAt: settings.lastPingAt,
        lastGscAt: settings.lastGscAt,
        gscConfigured: gscConfigured(),
        geminiConfigured: geminiConfigured(),
        indexNowEnabled: settings.indexNowEnabled,
        engines: availableEngines(),
        gscTotals: (settings.gscSummary as { totals?: unknown } | null)?.totals ?? null,
      },
    })
  } catch (e) {
    return seoError(e)
  }
}
