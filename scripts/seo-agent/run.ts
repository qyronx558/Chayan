/**
 * SEO autopilot worker, run from GitHub Actions straight against the database
 * (no Vercel compute), inside the existing Neon wake windows (docs/seo-autopilot.md).
 *
 *   npx tsx scripts/seo-agent/run.ts --scheduled          # the 6-hourly run (feeds workflow)
 *   npx tsx scripts/seo-agent/run.ts                      # a manual run (seo-autopilot workflow)
 *   npx tsx scripts/seo-agent/run.ts --dry                # draft + verify, write nothing, print previews
 *   npx tsx scripts/seo-agent/run.ts --shard 2/4          # one of 4 parallel shards
 *   npx tsx scripts/seo-agent/run.ts --max-tasks 200 --agents meta,answer
 *
 * Env: DATABASE_URL, CRON_SECRET (decrypts keys saved in the panel), optional GEMINI_API_KEY,
 * GROQ_API_KEY, TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID, NEXT_PUBLIC_APP_URL (revalidation).
 */
import "../ingest/env"
import { prisma } from "../../src/lib/prisma"
import { parseShard } from "../../src/lib/seo-agent/queue"
import { runAutopilot } from "../../src/lib/seo-agent/runner"
import { AGENT_IDS, type AgentId } from "../../src/lib/seo-agent/types"

const has = (name: string) => process.argv.includes(`--${name}`)
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set")
  const dry = has("dry")
  const shardArg = arg("shard")
  const shard = parseShard(shardArg)
  if (shardArg && !shard) throw new Error(`--shard must look like 1/4, got "${shardArg}"`)
  const maxTasks = Number(arg("max-tasks")) || undefined
  const agents = arg("agents")
    ?.split(",")
    .map((a) => a.trim())
    .filter((a): a is AgentId => (AGENT_IDS as readonly string[]).includes(a))
  const summary = await runAutopilot({
    trigger: dry ? "dry" : has("scheduled") ? "schedule" : "manual",
    shard,
    maxTasks,
    agents: agents?.length ? agents : undefined,
    githubRunId: process.env.GITHUB_RUN_ID ?? null,
    log: (m) => console.log(m),
  })
  if (summary.previews) {
    for (const p of summary.previews) {
      console.log(`\n── ${p.agent} · ${p.path} · ${p.passed ? "PASS" : p.skip ? `SKIP (${p.skip})` : p.error ? `ERROR (${p.error})` : "BLOCKED"}`)
      if (p.draft) console.log(p.draft)
      for (const c of p.checks) console.log(`   ${c.status === "pass" ? "✓" : c.status === "warn" ? "!" : "✗"} ${c.label}${c.detail ? ` - ${c.detail}` : ""}`)
    }
  }
  console.log(JSON.stringify({ ...summary, previews: summary.previews ? `${summary.previews.length} preview(s) above` : undefined }, null, 2))
  if (!summary.ok) process.exitCode = 1
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
