import { NextRequest, NextResponse } from "next/server"
import { seoError, seoGuard } from "@/lib/seo/api"
import { contentGaps, viralRadar } from "@/lib/seo/insights"
import { getSeoSettings } from "@/lib/seo/settings"

export const dynamic = "force-dynamic"

/** Viral radar (live, last N hours vs 7-day baseline) + trend opportunities. */
export async function GET(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const hours = Math.min(48, Math.max(1, Number(req.nextUrl.searchParams.get("hours") ?? 6) || 6))
  try {
    const settings = await getSeoSettings()
    const [radar, gaps] = await Promise.all([viralRadar(hours, settings.viralThreshold), contentGaps()])
    return NextResponse.json({ success: true, hours, threshold: settings.viralThreshold, radar, gaps, trends: settings.trends })
  } catch (e) {
    return seoError(e)
  }
}
