import { siteConfig } from "@/lib/constants"
import { prisma } from "@/lib/prisma"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"
import { noindexPaths } from "@/lib/seo/public"

/**
 * Google News sitemap: pages published in the last 48 hours (the window Google News reads).
 * https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
 */
export const revalidate = 21600

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;")

interface NewsItem {
  path: string
  title: string
  at: Date
  publication: string
}

export async function GET() {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")
  const since = new Date(Date.now() - 48 * 3600_000)
  const approved = { moderation: "APPROVED" as const, createdAt: { gte: since } }
  const sel = { slug: true, title: true, createdAt: true } as const
  let items: NewsItem[] = []
  try {
    const [jobs, results, admits, keys, admissions, blogs, hidden] = await Promise.all([
      prisma.job.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 300 }),
      prisma.result.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.admitCard.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.answerKey.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.admission.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.blogPost.findMany({ where: { published: true, moderation: "APPROVED", createdAt: { gte: since } }, select: sel, orderBy: { createdAt: "desc" }, take: 100 }),
      noindexPaths(),
    ])
    const map = (prefix: string, rows: { slug: string; title: string; createdAt: Date }[], publication: string = siteConfig.name) => rows.map((r) => ({ path: `${prefix}/${r.slug}`, title: r.title, at: r.createdAt, publication }))
    items = [
      ...map("/apply", jobs),
      ...map("/result", results),
      ...map("/admit-card", admits),
      ...map("/answer-key", keys),
      ...map("/admission", admissions),
      ...map(blogUrl(), blogs, QUICKX.name),
    ]
      .filter((i) => !hidden.has(i.path))
      .slice(0, 1000)
  } catch {
    // database unavailable: an empty, valid sitemap
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${items
  .map(
    (i) => `  <url>
    <loc>${esc(baseUrl + i.path)}</loc>
    <news:news>
      <news:publication><news:name>${esc(i.publication)}</news:name><news:language>en</news:language></news:publication>
      <news:publication_date>${i.at.toISOString()}</news:publication_date>
      <news:title>${esc(i.title)}</news:title>
    </news:news>
  </url>`
  )
  .join("\n")}
</urlset>`
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=21600" } })
}
