import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requireSuperAdmin } from "@/lib/location-api"
import { writeAuditLog } from "@/lib/moderation"
import { cancelWorkflowRun, dispatchConfig, FEEDS_WORKFLOW_FILE } from "@/lib/ingest/dispatch"

export const dynamic = "force-dynamic"

const schema = z.object({ id: z.number().int().positive() })

/** POST { id } → cancel a queued or running feed sync. */
export async function POST(request: NextRequest) {
  const g = await requireSuperAdmin("Only super admins can control private-job seeding")
  if (!g.ok) return g.response
  const cfg = dispatchConfig()
  if (!cfg) return NextResponse.json({ success: false, error: "INGEST_GITHUB_TOKEN is not set" }, { status: 400 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid run id" }, { status: 400 })
  const r = await cancelWorkflowRun(cfg, FEEDS_WORKFLOW_FILE, parsed.data.id)
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: r.status ?? 502 })
  await writeAuditLog({ action: "CANCEL", entity: "PrivateFeedRun", entityId: String(parsed.data.id), userId: g.user.id })
  return NextResponse.json({ success: true })
}
