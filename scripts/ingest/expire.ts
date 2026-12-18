/**
 * Daily expiry, run from GitHub Actions straight against the database: marks jobs
 * whose last date has passed as EXPIRED (same rules as /api/cron/expire-jobs), deletes
 * postings that expired long ago (Admin → Content cleanup), then asks the site to
 * refresh the affected pages once.
 *
 *   npx tsx scripts/ingest/expire.ts
 *
 * Env: DATABASE_URL, APP_URL + CRON_SECRET (page refresh; optional).
 */
import "./env"
import { prisma } from "../../src/lib/prisma"
import { todayIST } from "../../src/lib/ingest/normalize"
import { expirePrivateJobs } from "../../src/lib/private-jobs/lifecycle"
import { getRetentionSettings, purgeExpiredContent, type PurgeResult } from "../../src/lib/retention"
import { revalidateSite, type Revalidation } from "./site"
import { runAnalyticsRollup } from "../../src/lib/analytics/rollup"

async function main() {
  const cutoff = new Date(`${todayIST()}T00:00:00.000Z`)
  const { count } = await prisma.job.updateMany({
    where: { status: { not: "EXPIRED" }, lastDate: { lt: cutoff } },
    data: { status: "EXPIRED" },
  })
  const privateExpired = await expirePrivateJobs(cutoff)
  console.log(JSON.stringify({ expired: count, privateExpired }))

  let purged: PurgeResult | null = null
  const retention = await getRetentionSettings()
  if (retention.enabled) {
    purged = await purgeExpiredContent({ jobGraceDays: retention.jobGraceDays, privateJobGraceDays: retention.privateJobGraceDays }).catch((e) => {
      console.error(`cleanup failed: ${e instanceof Error ? e.message : e}`)
      return null
    })
    if (purged) console.log(JSON.stringify({ deleted: { jobs: purged.jobs, privateJobs: purged.privateJobs, capped: purged.capped } }))
  } else {
    console.log("cleanup is switched off in Admin")
  }

  try {
    console.log(JSON.stringify({ analytics: await runAnalyticsRollup() }))
  } catch (error) {
    console.error("analytics rollup failed:", error)
    process.exitCode = 1
  }

  const changes: Revalidation[] = [
    ...(count > 0 ? [{ kind: "job" as const, slugs: [] }] : []),
    ...(privateExpired > 0 ? [{ kind: "private-job" as const, slugs: [] }] : []),
    ...(purged?.slugs.job.length ? [{ kind: "job" as const, slugs: purged.slugs.job }] : []),
    ...(purged?.slugs.privateJob.length ? [{ kind: "private-job" as const, slugs: purged.slugs.privateJob }] : []),
  ]
  await revalidateSite(changes, (m) => console.log(m))
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
