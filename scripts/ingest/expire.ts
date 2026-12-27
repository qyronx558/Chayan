/**
 * Daily expiry, straight against the database: marks jobs
 * whose last date has passed as EXPIRED (same rules as /api/cron/expire-jobs), deletes
 * postings that expired long ago (Admin → Content cleanup), then asks the site to
 * refresh the affected pages once.
 *
 *   npx tsx scripts/ingest/expire.ts
 *
 * Env: DATABASE_URL, APP_URL + CRON_SECRET (page refresh; optional).
 */
import "./env"
import { todayIST } from "../../src/lib/ingest/normalize"
import { expirePrivateJobs } from "../../src/lib/private-jobs/lifecycle"
import { getRetentionSettings, purgeExpiredContent } from "../../src/lib/retention"
import { deleteOldActions } from "../../src/lib/agents/operator"
import { closingSoonSlugs, expireJobs, openJobs } from "../../src/lib/jobs/lifecycle"
import { isStartedDirectly, runStandalone } from "../agents/standalone"
import type { ShiftTask } from "../agents/task"
import type { Revalidation } from "./site"
import { runAnalyticsRollup } from "../../src/lib/analytics/rollup"

async function closeExpired(): Promise<Revalidation[]> {
  const cutoff = new Date(`${todayIST()}T00:00:00.000Z`)
  const expired = await expireJobs(cutoff)
  const opened = await openJobs(cutoff)
  const closingSoon = await closingSoonSlugs(cutoff)
  const privateExpired = await expirePrivateJobs(cutoff)
  console.log(JSON.stringify({ expired: expired.length, opened: opened.length, privateExpired: privateExpired.length }))
  console.log(JSON.stringify({ oldAgentCopiesDeleted: await deleteOldActions() }))

  const purged = await purgeOldPosts()
  await updateAnalytics()

  const jobSlugs = [...expired, ...opened, ...closingSoon, ...(purged?.slugs.job ?? [])]
  const privateSlugs = [...privateExpired, ...(purged?.slugs.privateJob ?? [])]
  return [
    ...(jobSlugs.length ? [{ kind: "job" as const, slugs: jobSlugs }] : []),
    ...(privateSlugs.length ? [{ kind: "private-job" as const, slugs: privateSlugs }] : []),
  ]
}

async function purgeOldPosts() {
  const retention = await getRetentionSettings()
  if (!retention.enabled) {
    console.log("cleanup is switched off in Admin")
    return null
  }
  try {
    const purged = await purgeExpiredContent({ jobGraceDays: retention.jobGraceDays, privateJobGraceDays: retention.privateJobGraceDays })
    console.log(JSON.stringify({ deleted: { jobs: purged.jobs, privateJobs: purged.privateJobs, capped: purged.capped } }))
    return purged
  } catch (error) {
    console.error(`cleanup failed: ${error instanceof Error ? error.message : error}`)
    process.exitCode = 1
    return null
  }
}

async function updateAnalytics(): Promise<void> {
  try {
    console.log(JSON.stringify({ analytics: await runAnalyticsRollup() }))
  } catch (error) {
    console.error("analytics rollup failed:", error)
    process.exitCode = 1
  }
}

export function expiryTask(): ShiftTask {
  return { name: "close expired jobs", write: closeExpired }
}

if (isStartedDirectly(import.meta.url)) void runStandalone(expiryTask())
