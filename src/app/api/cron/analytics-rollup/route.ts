import { NextRequest, NextResponse } from "next/server"
import { requireSecret } from "@/lib/ingest/auth"
import { runAnalyticsRollup } from "@/lib/analytics/rollup"
import { toErrorResponse } from "@/lib/errors"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const denied = requireSecret(request, "CRON_SECRET")
  if (denied) return denied
  try {
    return NextResponse.json({ success: true, ...(await runAnalyticsRollup()) })
  } catch (error) {
    return toErrorResponse(error, "Analytics rollup failed")
  }
}
