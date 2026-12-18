import { NextRequest, NextResponse } from "next/server"
import { requireSuperAdmin } from "@/lib/location-api"
import { migrationHint } from "@/lib/ingest/admin"
import { writeAuditLog } from "@/lib/moderation"
import { revalidatePublicContent } from "@/lib/cache"
import { contentTotals, getRetentionSettings, purgeExpiredContent, retentionPatchSchema, saveRetentionSettings, type PurgeResult } from "@/lib/retention"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const guard = () => requireSuperAdmin("Only super admins can manage content cleanup")

function preview(r: PurgeResult) {
  const { slugs: _slugs, ...rest } = r
  return rest
}

/** GET → settings, live / expired totals and a dry-run preview of the next cleanup. */
export async function GET() {
  const g = await guard()
  if (!g.ok) return g.response
  const settings = await getRetentionSettings()
  const [totals, next] = await Promise.all([
    contentTotals(),
    purgeExpiredContent({ jobGraceDays: settings.jobGraceDays, privateJobGraceDays: settings.privateJobGraceDays, dryRun: true }),
  ])
  return NextResponse.json({ success: true, settings, totals, preview: preview(next) })
}

export async function PATCH(request: NextRequest) {
  const g = await guard()
  if (!g.ok) return g.response
  const parsed = retentionPatchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid settings" }, { status: 400 })
  try {
    const settings = await saveRetentionSettings(parsed.data, g.user.id)
    await writeAuditLog({ action: "UPDATE", entity: "ContentRetentionSettings", entityId: "default", userId: g.user.id, details: JSON.stringify(parsed.data) })
    return NextResponse.json({ success: true, settings })
  } catch (e) {
    return NextResponse.json({ success: false, error: migrationHint(e) ?? "Failed to save settings" }, { status: 500 })
  }
}

/** POST → delete eligible expired postings now (same rules as the daily run). */
export async function POST() {
  const g = await guard()
  if (!g.ok) return g.response
  const settings = await getRetentionSettings()
  try {
    const r = await purgeExpiredContent({ jobGraceDays: settings.jobGraceDays, privateJobGraceDays: settings.privateJobGraceDays, maxPerKind: 1000 })
    try {
      if (r.jobs.deleted) for (const slug of r.slugs.job.slice(0, 300)) revalidatePublicContent("job", slug)
      if (r.privateJobs.deleted) for (const slug of r.slugs.privateJob.slice(0, 300)) revalidatePublicContent("private-job", slug)
    } catch (error) {
      console.error("[api/admin/retention] POST failed:", error)
    }
    await writeAuditLog({
      action: "DELETE",
      entity: "ContentCleanup",
      entityId: "manual",
      userId: g.user.id,
      details: JSON.stringify({ jobs: r.jobs, privateJobs: r.privateJobs, capped: r.capped }),
    })
    return NextResponse.json({ success: true, result: preview(r) })
  } catch (e) {
    return NextResponse.json({ success: false, error: migrationHint(e) ?? "Cleanup failed" }, { status: 500 })
  }
}
