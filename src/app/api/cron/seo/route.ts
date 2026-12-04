import { NextRequest, NextResponse } from "next/server"
import { parseTasks, runSeoTasks } from "@/lib/seo/jobs"

export const dynamic = "force-dynamic"
export const maxDuration = 300

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return process.env.NODE_ENV !== "production"
  return req.headers.get("authorization") === `Bearer ${secret}`
}

/**
 * HTTP fallback for the SEO schedule. The normal path is scripts/seo/run.ts inside
 * GitHub Actions (no Vercel compute). ?tasks=frequent|daily|scan,traffic,...
 * Scans are capped here so they fit one function invocation.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
  const url = new URL(req.url)
  const tasks = parseTasks(url.searchParams.get("tasks"))
  const results = await runSeoTasks(tasks, { maxDocs: Math.min(20000, Number(url.searchParams.get("max") ?? 6000) || 6000) })
  const ok = Object.values(results).every((r) => r.ok)
  return NextResponse.json({ success: ok, tasks, results }, { status: ok ? 200 : 207 })
}
