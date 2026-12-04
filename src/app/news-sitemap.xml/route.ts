import { prisma } from "@/lib/prisma"
import { noindexPaths } from "@/lib/seo/public"
import { isThinJob } from "@/lib/ingest/quality"

/**
 * Google News sitemap: pages published in the last 48 hours (the window Google News reads).
 * https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
 */
export const revalidate = 1800

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;")

export async function GET() {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")
  const since = new Date(Date.now() - 48 * 3600_000)
  const approved = { moderation: "APPROVED" as const, createdAt: { gte: since } }
  const sel = { slug: true, title: true, createdAt: true } as const
  let items: { path: string; title: string; at: Date }[] = []
  try {
    const [jobs, results, admits, keys, admissions, blogs, hidden] = await Promise.all([
      prisma.job.findMany({
        where: approved,
        // Thin jobs carry noindex and stay out of every sitemap (same rule as sitemap.ts).
        select: { ...sel, summary: true, totalVacancies: true, education: true, ageLimit: true, applicationFee: true, selectionProcess: true, salary: true, howToApply: true, importantDates: true, lastDate: true },
        orderBy: { createdAt: "desc" },
        take: 300,
      }),
      prisma.result.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.admitCard.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.answerKey.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.admission.findMany({ where: approved, select: sel, orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.blogPost.findMany({ where: { published: true, createdAt: { gte: since } }, select: sel, orderBy: { createdAt: "desc" }, take: 100 }),
      noindexPaths(),
    ])
    const map = (prefix: string, rows: { slug: string; title: string; createdAt: Date }[]) => rows.map((r) => ({ path: `${prefix}/${r.slug}`, title: r.title, at: r.createdAt }))
    items = [
      ...map("/apply", jobs.filter((j) => !isThinJob(j))),
      ...map("/result", results),
      ...map("/admit-card", admits),
      ...map("/answer-key", keys),
      ...map("/admission", admissions),
      ...map("/blog", blogs),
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
      <news:publication><news:name>ChayanJobs</news:name><news:language>en</news:language></news:publication>
      <news:publication_date>${i.at.toISOString()}</news:publication_date>
      <news:title>${esc(i.title)}</news:title>
    </news:news>
  </url>`
  )
  .join("\n")}
</urlset>`
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } })
}
