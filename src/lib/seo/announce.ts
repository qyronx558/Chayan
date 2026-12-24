import { after } from "next/server"
import { isProduction } from "@/lib/app-env"

let isScheduled = false

/**
 * Tells search engines about new and changed pages once the response is sent. Changes made before
 * it starts share one run. Outside a request (scripts, tests) it is skipped: the site is told
 * through /api/cron/revalidate instead.
 */
export function scheduleSearchEngineNotice(): void {
  if (!isProduction() || isScheduled) return
  try {
    after(announceChanges)
    isScheduled = true
  } catch {
    // no request scope
  }
}

async function announceChanges(): Promise<void> {
  isScheduled = false
  const [{ flushIndexNow }, { notifyGoogleOfJobs }] = await Promise.all([import("./indexnow"), import("./google-indexing")])
  const [indexNow, google] = await Promise.allSettled([flushIndexNow(), notifyGoogleOfJobs()])
  if (indexNow.status === "rejected") console.error("[seo/announce] IndexNow failed:", indexNow.reason)
  if (google.status === "rejected") console.error("[seo/announce] Google Indexing API failed:", google.reason)
}
