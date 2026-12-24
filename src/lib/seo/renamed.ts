import { DETAIL_ROUTE, revalidatePublicContent, type ContentKind } from "@/lib/cache"
import { prisma } from "@/lib/prisma"

/** Keeps the old address of a renamed post working: visitors and search engines are sent to the new one. */
export async function redirectRenamedPost(kind: ContentKind, oldSlug: string, newSlug: string): Promise<void> {
  const prefix = DETAIL_ROUTE[kind]
  if (!prefix || oldSlug === newSlug) return
  const fromPath = `${prefix}/${oldSlug}`
  const toPath = `${prefix}/${newSlug}`
  const redirect = { toPath, active: true, source: "auto" }
  try {
    await prisma.$transaction([
      prisma.seoRedirect.upsert({ where: { fromPath }, create: { fromPath, ...redirect }, update: redirect }),
      prisma.seoRedirect.updateMany({ where: { toPath: fromPath, active: true }, data: { toPath } }),
      prisma.seoRedirect.deleteMany({ where: { fromPath: toPath } }),
    ])
  } catch (error) {
    console.error(`[seo/renamed] Could not save the redirect from ${fromPath}:`, error)
  }
  revalidatePublicContent(kind, oldSlug)
}
