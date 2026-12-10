import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { geminiConfigured, suggestSeo } from "@/lib/seo/ai"
import { refreshPages } from "@/lib/seo/content-ops"
import { loadOne } from "@/lib/seo/entities"
import { resetPageOverride, savePageOverride } from "@/lib/seo/overrides"
import { getSeoSettings } from "@/lib/seo/settings"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { publicErrorMessage } from "@/lib/errors"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const schema = z.object({
  action: z.enum(["refresh", "noindex", "index", "reset", "ai-fill"]),
  items: z.array(z.object({ entityType: z.enum(SEO_ENTITY_TYPES), entityId: z.string().min(1).max(60) })).min(1).max(200),
})

/** Bulk actions on inventory rows. "ai-fill" writes AI meta + TL;DR + FAQ for up to 10 pages without any override yet. */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  const { action, items } = parsed.data
  try {
    if (action === "refresh") {
      const r = await refreshPages(items)
      await seoAudit("SEO_BULK_REFRESH", "SeoBulk", "refresh", g.user.id, { count: r.refreshed })
      return NextResponse.json({ success: true, ...r })
    }
    let done = 0
    const errors: string[] = []
    if (action === "ai-fill") {
      if (!geminiConfigured()) return badRequest("GEMINI_API_KEY is not set")
      const settings = await getSeoSettings()
      for (const it of items.slice(0, 10)) {
        try {
          const existing = await prisma.seoPage.findUnique({ where: { entityType_entityId: it }, select: { overriddenAt: true } })
          if (existing?.overriddenAt) continue // never overwrite a human's edit
          const doc = await loadOne(it.entityType, it.entityId, settings.templates)
          if (!doc) continue
          const s = await suggestSeo(doc)
          // Suggestions with numbers not found in the page are left for a human.
          if (s.ungrounded.length) {
            errors.push(`${doc.path}: skipped, unverified facts (${s.ungrounded.join(", ")})`)
            continue
          }
          await savePageOverride(it.entityType, it.entityId, { metaTitle: s.metaTitle || null, metaDescription: s.metaDescription || null, focusKeyword: s.focusKeyword || null, tldr: s.tldr || null, faq: s.faq.length ? s.faq : null }, g.user.id, "SEO_AI_FILL")
          done++
        } catch (e) {
          errors.push(publicErrorMessage(e, "Could not update this item"))
        }
      }
      return NextResponse.json({ success: true, done, errors })
    }
    for (const it of items) {
      try {
        if (action === "reset") await resetPageOverride(it.entityType, it.entityId, g.user.id)
        else await savePageOverride(it.entityType, it.entityId, { noindex: action === "noindex" }, g.user.id, action === "noindex" ? "SEO_NOINDEX" : "SEO_INDEX")
        done++
      } catch (e) {
        errors.push(publicErrorMessage(e, "Could not update this item"))
      }
    }
    return NextResponse.json({ success: true, done, errors })
  } catch (e) {
    return seoError(e, "Bulk action failed")
  }
}
