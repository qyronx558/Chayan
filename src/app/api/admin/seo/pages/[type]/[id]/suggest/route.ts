import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { badRequest, seoError, seoGuard } from "@/lib/seo/api"
import { geminiConfigured, suggestSeo } from "@/lib/seo/ai"
import { loadOne } from "@/lib/seo/entities"
import { getSeoSettings } from "@/lib/seo/settings"
import { isSeoEntityType } from "@/lib/seo/types"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/** AI draft of meta title, description, TL;DR and FAQ. Returned for review only - nothing is saved. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ type: string; id: string }> }) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { type, id } = await params
  if (!isSeoEntityType(type)) return badRequest("Unknown content type")
  if (!geminiConfigured()) return badRequest("GEMINI_API_KEY is not set")
  try {
    const settings = await getSeoSettings()
    const row = await prisma.seoPage.findUnique({ where: { entityType_entityId: { entityType: type, entityId: id } }, select: { metaTitle: true, metaDescription: true, focusKeyword: true, noindex: true, tldr: true, faq: true } })
    const doc = await loadOne(type, id, settings.templates, row ?? undefined)
    if (!doc) return NextResponse.json({ success: false, error: "Content not found" }, { status: 404 })
    const suggestion = await suggestSeo(doc)
    return NextResponse.json({ success: true, suggestion })
  } catch (e) {
    return seoError(e, "AI suggestion failed")
  }
}
