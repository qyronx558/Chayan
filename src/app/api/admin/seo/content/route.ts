import { NextResponse } from "next/server"
import { seoError, seoGuard } from "@/lib/seo/api"
import { chainGaps, freshnessQueue } from "@/lib/seo/content-ops"

export const dynamic = "force-dynamic"

/** Content tab: freshness queue (expired-but-indexable, stale but visited) and internal-link chain gaps. */
export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const [freshness, gaps] = await Promise.all([freshnessQueue(), chainGaps()])
    return NextResponse.json({ success: true, ...freshness, chainGaps: gaps })
  } catch (e) {
    return seoError(e)
  }
}
