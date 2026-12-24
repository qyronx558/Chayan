import type { MetadataRoute } from "next"
import { isProduction } from "@/lib/app-env"
import { generateSitemaps as privateJobSitemaps } from "@/app/sitemaps/private-jobs/sitemap"
import { getSeoSettingsSafe } from "@/lib/seo/settings"

export const revalidate = 86400

const ADSENSE_CRAWLER = "Mediapartners-Google"
/** Public list data. Google needs it to render filtered lists such as /jobs?search=SSC. */
const PUBLIC_LIST_APIS = ["/api/jobs?", "/api/private-jobs?", "/api/results?", "/api/admit-cards?", "/api/answer-keys?", "/api/admissions?", "/api/syllabus?"]
const BLOCKED_BOTS = ["AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "Bytespider", "PetalBot", "DataForSeoBot"]

export default async function robots(): Promise<MetadataRoute.Robots> {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")

  // Local and dev copies tell every crawler to stay out.
  if (!isProduction()) return { rules: { userAgent: "*", disallow: "/" } }

  // Private jobs live in their own sharded sitemaps (they can number in the hundreds of thousands).
  const [shards, seo] = await Promise.all([privateJobSitemaps(), getSeoSettingsSafe()])
  // AI crawlers a super admin switched off (Admin → SEO → AI search).
  const blockedAi = Object.entries(seo.aiBots).filter(([, allowed]) => allowed === false).map(([name]) => name)
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", ...PUBLIC_LIST_APIS],
        disallow: [
          "/admin/",
          "/api/",
          "/profile/",
          "/bookmarks/",
          "/applications/",
          "/employer/",
          "/browse",
          "/search",
          "/*/view$",
          "/apply/*/start",
          "/private-jobs/*/apply",
        ],
      },
      // AdSense's crawler must read every page that can carry ads, or ads go blank or off-topic.
      { userAgent: ADSENSE_CRAWLER, allow: "/" },
      { userAgent: BLOCKED_BOTS, disallow: "/" },
      ...(blockedAi.length ? [{ userAgent: blockedAi, disallow: "/" }] : []),
    ],
    sitemap: [
      `${baseUrl}/sitemap.xml`,
      `${baseUrl}/news-sitemap.xml`,
      ...shards.map(({ id }) => `${baseUrl}/sitemaps/private-jobs/sitemap/${id}.xml`),
    ],
  }
}
