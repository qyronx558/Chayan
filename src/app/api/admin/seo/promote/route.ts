import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { revalidatePublicContent } from "@/lib/cache"
import { FEATURED_TYPE_LABELS } from "@/lib/featured"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { refreshPages } from "@/lib/seo/content-ops"
import { SEO_ENTITY_LABEL, SEO_ENTITY_TYPES } from "@/lib/seo/types"

export const dynamic = "force-dynamic"

const schema = z.object({
  entityType: z.enum(SEO_ENTITY_TYPES),
  entityId: z.string().min(1).max(60),
  feature: z.boolean().default(false),
  pin: z.boolean().default(false),
  days: z.number().int().min(1).max(30).default(3),
})

/** Promote a hot page: put it on the homepage slider (optionally pinned) and refresh + ping it. */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  const { entityType, entityId, feature, pin, days } = parsed.data
  try {
    const page = await prisma.seoPage.findUnique({ where: { entityType_entityId: { entityType, entityId } }, select: { path: true, title: true } })
    if (!page) return NextResponse.json({ success: false, error: "Run a scan first: page is not in the inventory" }, { status: 404 })
    let featuredId: string | null = null
    if (feature) {
      const existing = await prisma.featuredItem.findFirst({ where: { linkUrl: page.path, isActive: true }, select: { id: true } })
      if (existing) {
        featuredId = existing.id
        await prisma.featuredItem.update({ where: { id: existing.id }, data: { isPinned: pin, endDate: new Date(Date.now() + days * 86_400_000) } })
      } else {
        const item = await prisma.featuredItem.create({
          data: {
            title: page.title.slice(0, 200),
            type: FEATURED_TYPE_LABELS[entityType] ? entityType : "OTHER",
            badge: "Trending",
            info: SEO_ENTITY_LABEL[entityType],
            linkUrl: page.path,
            ctaUrl: page.path,
            isActive: true,
            isPinned: pin,
            startDate: new Date(),
            endDate: new Date(Date.now() + days * 86_400_000),
          },
        })
        featuredId = item.id
      }
      revalidatePublicContent("featured")
    }
    const refresh = await refreshPages([{ entityType, entityId }])
    await seoAudit("SEO_PROMOTE", "SeoPage", `${entityType}:${entityId}`, g.user.id, { path: page.path, feature, pin, days, featuredId })
    return NextResponse.json({ success: true, featuredId, refresh })
  } catch (e) {
    return seoError(e, "Promote failed")
  }
}
