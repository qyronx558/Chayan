import { NextRequest, NextResponse } from "next/server"
import { runNewsletterDigest } from "@/lib/newsletter-digest"
import { toErrorResponse } from "@/lib/errors"
import { requireSecret } from "@/lib/ingest/auth"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const denied = requireSecret(request, "CRON_SECRET")
  if (denied) return denied

  try {
    const result = await runNewsletterDigest()
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error("[newsletter-cron] failed:", error)
    return toErrorResponse(error, "Digest failed")
  }
}
