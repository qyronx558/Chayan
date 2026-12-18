import { NextRequest, NextResponse } from "next/server"
import { requireSecret } from "@/lib/ingest/auth"
import { parseTasks, runSeoTasks } from "@/lib/seo/jobs"

export const dynamic = "force-dynamic"
export const maxDuration = 300

/**
 * HTTP fallback for the SEO schedule. The normal path is scripts/seo/run.ts inside
 * GitHub Actions (no Vercel compute). ?tasks=frequent|daily|scan,traffic,...
 * Scans are capped here so they fit one function invocation.
 */
export async function GET(req: NextRequest) {
  const denied = requireSecret(req, "CRON_SECRET")
  if (denied) return denied
  const url = new URL(req.url)
  const tasks = parseTasks(url.searchParams.get("tasks"))
  const results = await runSeoTasks(tasks, { maxDocs: Math.min(20000, Number(url.searchParams.get("max") ?? 6000) || 6000) })
  const ok = Object.values(results).every((r) => r.ok)
  return NextResponse.json({ success: ok, tasks, results }, { status: ok ? 200 : 207 })
}
