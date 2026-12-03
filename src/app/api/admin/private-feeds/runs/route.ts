import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requireSuperAdmin } from "@/lib/location-api"
import { writeAuditLog } from "@/lib/moderation"
import { dispatchConfig, dispatchWorkflow, FEEDS_WORKFLOW_FILE, listWorkflowRuns } from "@/lib/ingest/dispatch"

export const dynamic = "force-dynamic"

const guard = () => requireSuperAdmin("Only super admins can control private-job seeding")

const NOT_CONFIGURED =
  "Run now is not set up: add INGEST_GITHUB_TOKEN (GitHub token with Actions read & write on this repo) to the site's environment variables."

const runSchema = z.object({ allSources: z.boolean().optional().default(false) })

/** GET → latest runs of the private-job-feeds workflow. */
export async function GET() {
  const g = await guard()
  if (!g.ok) return g.response
  const cfg = dispatchConfig()
  if (!cfg) return NextResponse.json({ success: true, configured: false, runs: [] })
  const r = await listWorkflowRuns(cfg, FEEDS_WORKFLOW_FILE)
  if (!r.ok) return NextResponse.json({ success: true, configured: true, runs: [], error: r.error })
  return NextResponse.json({ success: true, configured: true, runs: r.runs })
}

/** POST { allSources? } → start the private-job-feeds workflow now (runs even while paused). */
export async function POST(request: NextRequest) {
  const g = await guard()
  if (!g.ok) return g.response
  const cfg = dispatchConfig()
  if (!cfg) return NextResponse.json({ success: false, error: NOT_CONFIGURED }, { status: 400 })
  const parsed = runSchema.safeParse((await request.json().catch(() => null)) ?? {})
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 })

  const inputs = { manual: "true", all_sources: String(parsed.data.allSources) }
  const started = await dispatchWorkflow(cfg, inputs, fetch, FEEDS_WORKFLOW_FILE)
  if (!started.ok) return NextResponse.json({ success: false, error: started.error }, { status: 502 })
  await writeAuditLog({ action: "RUN", entity: "PrivateFeedRun", entityId: parsed.data.allSources ? "all" : "due", userId: g.user.id, details: JSON.stringify(inputs) })
  return NextResponse.json({ success: true })
}
