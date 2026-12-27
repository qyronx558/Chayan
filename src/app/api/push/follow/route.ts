import { NextRequest, NextResponse } from "next/server"
import { toErrorResponse } from "@/lib/errors"
import { isFeatureEnabled } from "@/lib/features"
import { parseBody } from "@/lib/ingest/auth"
import { deviceFollowsSchema, saveDeviceFollows } from "@/lib/push/follows"
import { clientIp, ipRules, rateLimit, TOO_MANY_ATTEMPTS } from "@/lib/rate-limit"

const SAVES_PER_HOUR = 120

/** Replaces everything a device follows. An empty list forgets the device. */
export async function PUT(request: NextRequest) {
  if (!isFeatureEnabled("pushAlerts")) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 })
  try {
    const rules = ipRules("push-follow", clientIp(request), SAVES_PER_HOUR, 3600)
    if (rules.length && !(await rateLimit(rules)).ok) return NextResponse.json({ success: false, error: TOO_MANY_ATTEMPTS }, { status: 429 })
    const parsed = await parseBody(request, deviceFollowsSchema)
    if ("response" in parsed) return parsed.response
    return NextResponse.json({ success: true, data: await saveDeviceFollows(parsed.data) })
  } catch (error) {
    return toErrorResponse(error, "Your alerts could not be saved. Try again.")
  }
}
