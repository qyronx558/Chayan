import { NextRequest, NextResponse } from "next/server"
import { toErrorResponse } from "@/lib/errors"
import { requireSuperAdmin } from "@/lib/location-api"
import { writeAuditLog } from "@/lib/moderation"
import { newsSettingsSchema, readNewsSettings, saveNewsSettings } from "@/lib/news/settings"
import { countNewsToday, loadLatestNews } from "@/lib/news/store"

export const dynamic = "force-dynamic"

const guard = () => requireSuperAdmin("Only super admins can manage news")

export async function GET() {
  try {
    const access = await guard()
    if (!access.ok) return access.response
    const [settings, publishedToday, stories] = await Promise.all([readNewsSettings(), countNewsToday(new Date()), loadLatestNews()])
    return NextResponse.json({ success: true, settings, publishedToday, stories })
  } catch (error) {
    return toErrorResponse(error, "Failed to load the news settings")
  }
}

export async function PUT(request: NextRequest) {
  try {
    const access = await guard()
    if (!access.ok) return access.response
    const parsed = newsSettingsSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })
    await saveNewsSettings(parsed.data, access.user.id)
    await writeAuditLog({ action: "UPDATE", entity: "NewsSettings", entityId: "default", userId: access.user.id, details: JSON.stringify(parsed.data) })
    return NextResponse.json({ success: true, settings: parsed.data })
  } catch (error) {
    return toErrorResponse(error, "Failed to save the news settings")
  }
}
