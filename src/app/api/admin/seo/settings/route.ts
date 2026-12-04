import { NextRequest, NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { DEFAULT_LLMS_INTRO } from "@/lib/seo/llms"
import { AI_CRAWLERS } from "@/lib/seo/referrers"
import { getSeoSettings, saveSeoSettings, seoSettingsPatchSchema } from "@/lib/seo/settings"
import { DEFAULT_TEMPLATES, TEMPLATE_TOKENS } from "@/lib/seo/templates"

export const dynamic = "force-dynamic"

export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const settings = await getSeoSettings()
    return NextResponse.json({ success: true, settings, defaults: { templates: DEFAULT_TEMPLATES, tokens: TEMPLATE_TOKENS, llmsIntro: DEFAULT_LLMS_INTRO, crawlers: AI_CRAWLERS } })
  } catch (e) {
    return seoError(e)
  }
}

export async function PATCH(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = seoSettingsPatchSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid settings")
  try {
    const settings = await saveSeoSettings(parsed.data, g.user.id)
    // Public files that read these settings.
    if (parsed.data.aiBots) revalidatePath("/robots.txt")
    if (parsed.data.llmsAuto !== undefined || parsed.data.llmsIntro !== undefined) {
      revalidatePath("/llms.txt")
      revalidatePath("/llms-full.txt")
    }
    if (parsed.data.indexNowEnabled) revalidatePath("/indexnow-key.txt")
    await seoAudit("SEO_SETTINGS", "SeoSettings", "default", g.user.id, parsed.data)
    return NextResponse.json({ success: true, settings })
  } catch (e) {
    return seoError(e, "Failed to save settings")
  }
}
