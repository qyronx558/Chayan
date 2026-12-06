import { NextResponse } from "next/server"
import { seoError, seoGuard } from "@/lib/seo/api"
import { autopilotOverview } from "@/lib/seo-agent/overview"

export const dynamic = "force-dynamic"

/** Mission Control: switches, KPIs, pipeline, per-agent stats and eligibility, recent activity. */
export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    return NextResponse.json({ success: true, ...(await autopilotOverview()) })
  } catch (e) {
    return seoError(e)
  }
}
