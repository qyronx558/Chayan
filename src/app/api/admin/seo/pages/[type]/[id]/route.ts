import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { badRequest, readJson, seoError, seoGuard } from "@/lib/seo/api"
import { auditDoc } from "@/lib/seo/audit"
import { faqList, loadOne } from "@/lib/seo/entities"
import { overridePatchSchema, pageHistory, resetPageOverride, savePageOverride } from "@/lib/seo/overrides"
import { getSeoSettings } from "@/lib/seo/settings"
import { DEFAULT_TEMPLATES } from "@/lib/seo/templates"
import { isSeoEntityType } from "@/lib/seo/types"

export const dynamic = "force-dynamic"

type Ctx = { params: Promise<{ type: string; id: string }> }

/** One page: live audit (computed now), stored overrides, traffic, top queries, change history. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { type, id } = await params
  if (!isSeoEntityType(type)) return badRequest("Unknown content type")
  try {
    const settings = await getSeoSettings()
    const row = await prisma.seoPage.findUnique({ where: { entityType_entityId: { entityType: type, entityId: id } } })
    const override = row ? { metaTitle: row.metaTitle, metaDescription: row.metaDescription, focusKeyword: row.focusKeyword, noindex: row.noindex, tldr: row.tldr, faq: row.faq } : undefined
    const doc = await loadOne(type, id, settings.templates, override)
    if (!doc) return NextResponse.json({ success: false, error: "Content not found" }, { status: 404 })
    const audit = auditDoc(doc)
    const [queries, history] = await Promise.all([
      prisma.seoQuery.findMany({ where: { page: doc.path }, orderBy: { impressions: "desc" }, take: 20 }),
      pageHistory(type, id),
    ])
    const { body, ...docLite } = doc
    return NextResponse.json({
      success: true,
      doc: { ...docLite, bodyPreview: body.slice(0, 1200), words: body.split(/\s+/).filter(Boolean).length },
      audit,
      overrides: row
        ? { metaTitle: row.metaTitle, metaDescription: row.metaDescription, focusKeyword: row.focusKeyword, canonical: row.canonical, noindex: row.noindex, ogImage: row.ogImage, tldr: row.tldr, faq: faqList(row.faq) }
        : null,
      metrics: row
        ? { views24h: row.views24h, views7d: row.views7d, velocity: row.velocity, searchVisits7d: row.searchVisits7d, aiVisits7d: row.aiVisits7d, socialVisits7d: row.socialVisits7d, gscClicks: row.gscClicks, gscImpressions: row.gscImpressions, gscCtr: row.gscCtr, gscPosition: row.gscPosition, indexStatus: row.indexStatus, indexCheckedAt: row.indexCheckedAt, lastPingedAt: row.lastPingedAt }
        : null,
      template: settings.templates[type] ?? null,
      defaultTemplate: DEFAULT_TEMPLATES[type],
      queries,
      history: history.map((h) => ({ id: h.id, action: h.action, at: h.createdAt, by: h.user?.name ?? h.user?.email ?? "system", details: h.details ? JSON.parse(h.details) : null })),
    })
  } catch (e) {
    return seoError(e)
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { type, id } = await params
  if (!isSeoEntityType(type)) return badRequest("Unknown content type")
  const parsed = overridePatchSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  try {
    const { audit } = await savePageOverride(type, id, parsed.data, g.user.id)
    return NextResponse.json({ success: true, audit })
  } catch (e) {
    return seoError(e, "Failed to save")
  }
}

/** Clears every override for the page (back to template / page defaults). */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { type, id } = await params
  if (!isSeoEntityType(type)) return badRequest("Unknown content type")
  try {
    const { audit } = await resetPageOverride(type, id, g.user.id)
    return NextResponse.json({ success: true, audit })
  } catch (e) {
    return seoError(e, "Failed to reset")
  }
}
