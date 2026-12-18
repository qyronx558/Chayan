import { NextRequest, NextResponse } from "next/server"
import { classifyAgent, deviceFromUa } from "@/lib/analytics/parse"
import { countBatch, parseTrackBatch } from "@/lib/analytics/ingest"
import { saveBatchCounters } from "@/lib/analytics/counter-store"

export const dynamic = "force-dynamic"

const NO_CONTENT = () => new NextResponse(null, { status: 204 })

export async function POST(req: NextRequest) {
  if (req.headers.get("dnt") === "1") return NO_CONTENT()
  const batch = parseTrackBatch(await req.json().catch(() => null))
  if (batch.views.length === 0 && batch.vitals.length === 0) return NO_CONTENT()

  const userAgent = req.headers.get("user-agent")
  const counters = countBatch(batch, {
    isHuman: classifyAgent(userAgent) === "human",
    device: deviceFromUa(userAgent),
    siteHost: req.headers.get("host") ?? new URL(req.url).host,
    now: new Date(),
  })
  try {
    await saveBatchCounters(counters)
  } catch (error) {
    console.error(`[track/view] Could not save ${batch.views.length} views and ${batch.vitals.length} vitals:`, error)
  }
  return NO_CONTENT()
}
