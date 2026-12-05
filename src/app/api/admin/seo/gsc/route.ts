import { NextResponse } from "next/server"
import { seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { syncSearchConsole } from "@/lib/seo/gsc"

export const dynamic = "force-dynamic"
export const maxDuration = 120

/** Pull Search Console data now (normally done by the daily schedule). */
export async function POST() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const result = await syncSearchConsole()
    await seoAudit("SEO_GSC_SYNC", "SeoSettings", "default", g.user.id, result)
    return NextResponse.json({ success: result.ok, result, error: result.skipped })
  } catch (e) {
    return seoError(e, "Search Console sync failed")
  }
}
