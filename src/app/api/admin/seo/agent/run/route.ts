import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { cancelWorkflowRun, dispatchConfig, dispatchWorkflow } from "@/lib/ingest/dispatch"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { AUTOPILOT_WORKFLOW } from "@/lib/seo-agent/overview"
import { runAutopilot } from "@/lib/seo-agent/runner"
import { AGENT_IDS } from "@/lib/seo-agent/types"

export const dynamic = "force-dynamic"
export const maxDuration = 120

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("dispatch"), dryRun: z.boolean().default(false), maxTasks: z.number().int().min(1).max(2000).optional(), shards: z.number().int().min(1).max(16).optional() }),
  z.object({ action: z.literal("inline"), dryRun: z.boolean().default(false), maxTasks: z.number().int().min(1).max(8).default(5), agents: z.array(z.enum(AGENT_IDS)).optional() }),
  z.object({ action: z.literal("cancel"), runId: z.number().int().positive() }),
])

const NOT_CONFIGURED = "Background runs need INGEST_GITHUB_TOKEN (GitHub token with Actions read & write). You can still run a small batch here."

/**
 * dispatch: start the seo-autopilot GitHub workflow (the real worker, sharded).
 * inline:   a small run inside this request (≤ 8 pages), for trying settings out.
 * cancel:   stop a running workflow.
 */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid request")
  const body = parsed.data
  try {
    if (body.action === "inline") {
      const summary = await runAutopilot({ trigger: body.dryRun ? "dry" : "inline", maxTasks: body.maxTasks, agents: body.agents })
      await seoAudit(body.dryRun ? "SEO_AGENT_DRY_RUN" : "SEO_AGENT_RUN", "SeoAgentRun", summary.runId ?? "inline", g.user.id, { ...summary, previews: undefined })
      return NextResponse.json({ success: true, summary })
    }
    const cfg = dispatchConfig()
    if (!cfg) return badRequest(NOT_CONFIGURED)
    if (body.action === "cancel") {
      const r = await cancelWorkflowRun(cfg, AUTOPILOT_WORKFLOW, body.runId)
      if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: r.status ?? 502 })
      await seoAudit("SEO_AGENT_CANCEL", "SeoAgentRun", String(body.runId), g.user.id, {})
      return NextResponse.json({ success: true })
    }
    const inputs = { dry_run: String(body.dryRun), max_tasks: String(body.maxTasks ?? ""), shards: String(body.shards ?? "") }
    const started = await dispatchWorkflow(cfg, inputs, fetch, AUTOPILOT_WORKFLOW)
    if (!started.ok) return NextResponse.json({ success: false, error: started.error }, { status: 502 })
    await seoAudit("SEO_AGENT_DISPATCH", "SeoAgentRun", "github", g.user.id, inputs)
    return NextResponse.json({ success: true })
  } catch (e) {
    return seoError(e, "Run failed")
  }
}
