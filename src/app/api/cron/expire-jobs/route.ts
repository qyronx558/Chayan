import { NextRequest, NextResponse } from "next/server"
import { expireJobs } from "@/lib/jobs/lifecycle"
import { revalidateSlugs } from "@/lib/revalidate-content"
import { requireSecret } from "@/lib/ingest/auth"
import { todayIST } from "@/lib/ingest/normalize"
import { expirePrivateJobs } from "@/lib/private-jobs/lifecycle"

export const dynamic = "force-dynamic"

/**
 * GET (Bearer CRON_SECRET) - marks jobs whose last date has passed as EXPIRED,
 * so listings, location pages and ads never point readers at closed forms.
 */
export async function GET(request: NextRequest) {
  const denied = requireSecret(request, "CRON_SECRET")
  if (denied) return denied
  // lastDate is stored as a calendar day; anything before today (IST) is closed.
  const cutoff = new Date(`${todayIST()}T00:00:00.000Z`)
  const expired = await expireJobs(cutoff)
  // Private jobs: past last date, or past the hard expiry of feed postings.
  const privateExpired = await expirePrivateJobs(cutoff)
  try {
    if (expired.length) await revalidateSlugs("job", expired)
    if (privateExpired.length) await revalidateSlugs("private-job", privateExpired)
  } catch (error) {
    console.error("[api/cron/expire-jobs] revalidateSlugs failed:", error)
  }
  return NextResponse.json({ success: true, expired: expired.length, privateExpired: privateExpired.length })
}
