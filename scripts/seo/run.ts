/**
 * SEO command-center schedule, run from GitHub Actions straight against the database
 * (no Vercel compute), inside the ingest wake windows (docs/neon-compute-budget.md).
 *
 *   npx tsx scripts/seo/run.ts --tier frequent     # incremental scan, traffic, IndexNow flush
 *   npx tsx scripts/seo/run.ts --tier daily        # + full scan, Search Console, trends, AI visibility, weekly report
 *   npx tsx scripts/seo/run.ts --tier auto         # daily if the last daily run is > 20 h old, else frequent
 *   npx tsx scripts/seo/run.ts --tasks scan,traffic
 *
 * Env: DATABASE_URL, NEXT_PUBLIC_APP_URL, CRON_SECRET (decrypts keys saved in the panel); optional GEMINI_API_KEY, PERPLEXITY_API_KEY,
 * OPENAI_API_KEY, GSC_CLIENT_EMAIL, GSC_PRIVATE_KEY, GSC_SITE_URL, RESEND_API_KEY,
 * TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
 */
import "../ingest/env"
import { prisma } from "../../src/lib/prisma"
import { parseTasks, runSeoTasks, TIERS } from "../../src/lib/seo/jobs"
import { getSeoSettings } from "../../src/lib/seo/settings"

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set")
  let tier = arg("tier")
  if (tier === "auto") {
    // GitHub cron can start hours late, so "daily" means: the first run 20 h after the last daily one.
    const s = await getSeoSettings()
    if (!s.migrated) {
      console.log("SEO tables are missing (run prisma migrate deploy): skipping.")
      return
    }
    if (!s.scheduleEnabled) {
      console.log("Scheduled SEO work is switched off in Admin → SEO → Settings: skipping.")
      return
    }
    const last = (s.trends as { fetchedAt?: string } | null)?.fetchedAt
    // First run ever (empty inventory) or 20 h since the last daily run → daily tier (includes a full scan).
    const empty = (await prisma.seoPage.count()) === 0
    tier = empty || !last || Date.now() - new Date(last).getTime() > 20 * 3600_000 ? "daily" : "frequent"
  }
  const tasks = tier === "daily" || tier === "frequent" ? TIERS[tier] : parseTasks(arg("tasks") ?? tier ?? "frequent")
  console.log(`SEO tasks: ${tasks.join(", ")}`)
  const results = await runSeoTasks(tasks, { log: (m) => console.log(m) })
  console.log(JSON.stringify(results, null, 2))
  if (Object.values(results).some((r) => !r.ok)) process.exitCode = 1
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
