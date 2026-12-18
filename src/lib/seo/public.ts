import { cache } from "react"
import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { faqList, linkList } from "./entities"
import type { FaqItem, SeoEntityType } from "./types"

/**
 * Read helpers used by public pages. Every call is one indexed lookup, runs only when
 * the (ISR-cached) page regenerates, and never throws: before the migration has run,
 * or if the database hiccups, pages render exactly as they did without the SEO panel.
 */

export interface PageSeo {
  metaTitle: string | null
  metaDescription: string | null
  canonical: string | null
  noindex: boolean
  ogImage: string | null
  tldr: string | null
  faq: FaqItem[]
  relatedLinks: { path: string; title: string }[]
}

export const getPageSeo = cache(async (entityType: SeoEntityType, entityId: string): Promise<PageSeo | null> => {
  try {
    const row = await prisma.seoPage.findUnique({
      where: { entityType_entityId: { entityType, entityId } },
      select: { metaTitle: true, metaDescription: true, canonical: true, noindex: true, ogImage: true, tldr: true, faq: true, relatedLinks: true, overriddenAt: true },
    })
    if (!row || !row.overriddenAt) return null
    return { ...row, faq: faqList(row.faq), relatedLinks: linkList(row.relatedLinks) }
  } catch {
    return null
  }
})

/** Merges super-admin overrides into a page's generated metadata. */
export async function withSeoOverrides(metadata: Metadata, entityType: SeoEntityType, entityId: string): Promise<Metadata> {
  const seo = await getPageSeo(entityType, entityId)
  if (!seo) return metadata
  const out: Metadata = { ...metadata }
  if (seo.metaTitle) {
    // absolute: the override is the full title, the layout's "| ChayanJobs" template is not appended.
    out.title = { absolute: seo.metaTitle }
    out.openGraph = { ...(metadata.openGraph ?? {}), title: seo.metaTitle }
    out.twitter = { ...(metadata.twitter ?? {}), title: seo.metaTitle }
  }
  if (seo.metaDescription) {
    out.description = seo.metaDescription
    out.openGraph = { ...(out.openGraph ?? {}), description: seo.metaDescription }
    out.twitter = { ...(out.twitter ?? {}), description: seo.metaDescription }
  }
  if (seo.canonical) out.alternates = { ...(metadata.alternates ?? {}), canonical: seo.canonical }
  if (seo.ogImage) {
    out.openGraph = { ...(out.openGraph ?? {}), images: [{ url: seo.ogImage }] }
    out.twitter = { ...(out.twitter ?? {}), images: [seo.ogImage] }
  }
  if (seo.noindex) out.robots = { index: false, follow: true }
  return out
}

/** Paths a super admin marked noindex (sitemaps leave them out). */
export async function noindexPaths(): Promise<Set<string>> {
  try {
    const rows = await prisma.seoPage.findMany({ where: { noindex: true }, select: { path: true } })
    return new Set(rows.map((r) => r.path))
  } catch {
    return new Set()
  }
}

/**
 * Called by detail pages when the slug does not exist: follows an active redirect
 * (308), otherwise records the 404 for the Redirects tab and renders not-found.
 * ISR caches the outcome, so a hot dead URL costs one lookup per revalidation.
 */
export async function missingPage(path: string): Promise<never> {
  let target: string | null = null
  if (path.length > 300) notFound()
  try {
    const row = await prisma.seoRedirect.findUnique({ where: { fromPath: path }, select: { toPath: true, active: true } })
    if (row?.active && row.toPath && row.toPath !== path) {
      target = row.toPath
      await prisma.seoRedirect.update({ where: { fromPath: path }, data: { hits: { increment: 1 }, lastHitAt: new Date() } })
    } else {
      await prisma.seoRedirect.upsert({
        where: { fromPath: path },
        create: { fromPath: path, source: "404", hits: 1, lastHitAt: new Date() },
        update: { hits: { increment: 1 }, lastHitAt: new Date() },
      })
    }
  } catch (error) {
    console.error("[seo/public] prisma.seoRedirect.findUnique failed:", error)
  }
  if (target) permanentRedirect(target)
  notFound()
}
