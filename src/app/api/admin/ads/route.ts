import { NextRequest, NextResponse } from "next/server"
import { adsSettingsSchema } from "@/lib/ads/schema"
import { readAdsSettings, saveAdsSettings } from "@/lib/ads/store"
import { migrationHint } from "@/lib/ingest/admin"
import { requireSuperAdmin } from "@/lib/location-api"
import { writeAuditLog } from "@/lib/moderation"

export const dynamic = "force-dynamic"

const guard = () => requireSuperAdmin("Only super admins can manage ads")

export async function GET() {
  const access = await guard()
  if (!access.ok) return access.response
  try {
    return NextResponse.json({ success: true, ...(await readAdsSettings()) })
  } catch (error) {
    console.error("[api/admin/ads] GET failed:", error)
    return NextResponse.json({ success: false, error: "We couldn't load the ad settings. Try again." }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const access = await guard()
  if (!access.ok) return access.response
  const parsed = adsSettingsSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "These ad settings are not valid" }, { status: 400 })
  }
  try {
    const { data: settings } = parsed
    const saved = await saveAdsSettings(settings, access.user.id)
    await writeAuditLog({
      action: "UPDATE",
      entity: "AdsSettings",
      entityId: "default",
      userId: access.user.id,
      details: JSON.stringify({ enabled: settings.enabled, socialBar: settings.socialBar, listFrequency: settings.listFrequency, ads: settings.units.map((unit) => unit.name) }),
    })
    return NextResponse.json({ success: true, ...saved })
  } catch (error) {
    console.error("[api/admin/ads] PUT failed:", error)
    return NextResponse.json({ success: false, error: migrationHint(error) ?? "We couldn't save the ad settings. Try again." }, { status: 500 })
  }
}
