import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { dispatchConfig, listWorkflowRuns, FEEDS_WORKFLOW_FILE } from "@/lib/ingest/dispatch"
import { seoError, seoGuard } from "@/lib/seo/api"
import { AUTOPILOT_WORKFLOW } from "@/lib/seo-agent/overview"

export const dynamic = "force-dynamic"

/**
 * Run history from the database, plus live GitHub Actions status for the console.
 * The live part reads GitHub, not Postgres, so watching a run never wakes the database.
 */
export async function GET(req: Request) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const liveOnly = new URL(req.url).searchParams.get("live") === "1"
  try {
    const cfg = dispatchConfig()
    const [runs, gh, ghFeeds] = await Promise.all([
      liveOnly ? Promise.resolve([]) : prisma.seoAgentRun.findMany({ orderBy: { startedAt: "desc" }, take: 60 }),
      cfg ? listWorkflowRuns(cfg, AUTOPILOT_WORKFLOW, fetch, 10) : Promise.resolve(null),
      cfg && !liveOnly ? listWorkflowRuns(cfg, FEEDS_WORKFLOW_FILE, fetch, 5) : Promise.resolve(null),
    ])
    return NextResponse.json({
      success: true,
      configured: !!cfg,
      runs,
      github: gh?.ok ? gh.runs : [],
      scheduled: ghFeeds?.ok ? ghFeeds.runs : [],
      githubError: gh && !gh.ok ? gh.error : null,
    })
  } catch (e) {
    return seoError(e)
  }
}
