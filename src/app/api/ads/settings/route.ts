import { publicApiResponse } from "@/lib/cache"
import { getPublicAdsSettings } from "@/lib/ads/store"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const MAX_AGE_SECONDS = 60

/** What the ad slots on public pages should show. Contains no private data. */
export async function GET() {
  try {
    return publicApiResponse(await getPublicAdsSettings(), MAX_AGE_SECONDS)
  } catch (error) {
    console.error("[api/ads/settings] GET failed:", error)
    return NextResponse.json({ success: false, error: "Ad settings are not available" }, { status: 503, headers: { "Cache-Control": "no-store" } })
  }
}
