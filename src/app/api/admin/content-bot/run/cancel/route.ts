import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { dispatchConfig, requireBotAdmin, WORKFLOW_FILE } from "@/lib/ingest/admin"
import { cancelWorkflowRun } from "@/lib/ingest/dispatch"
import { writeAuditLog } from "@/lib/moderation"

export const dynamic = "force-dynamic"

const schema = z.object({ id: z.number().int().positive() })

/** POST { id } → cancel a queued or running content-ingest run. */
export async function POST(request: NextRequest) {
  const guard = await requireBotAdmin()
  if (!guard.ok) return guard.response
  const cfg = dispatchConfig()
  if (!cfg) return NextResponse.json({ success: false, error: "INGEST_GITHUB_TOKEN is not set" }, { status: 400 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid run id" }, { status: 400 })
  const r = await cancelWorkflowRun(cfg, WORKFLOW_FILE, parsed.data.id)
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: r.status ?? 502 })
  await writeAuditLog({ action: "CANCEL", entity: "IngestRun", entityId: String(parsed.data.id), userId: guard.user.id })
  return NextResponse.json({ success: true })
}
