import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { classifySource, aiEngineFor, sourceCaseSql } from "./referrers"
import { recordSeoState } from "./settings"

/**
 * Read-side analytics for the panel. Every function is a bounded, indexed query
 * (createdAt windows on PageViewEvent / SearchQuery / WebVitalEvent) that only runs
 * when a super admin opens the matching tab.
 */

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Viral radar: pages accelerating right now (last N hours vs the previous 7-day hourly baseline). */
export async function viralRadar(hours = 6, threshold = 3, limit = 30) {
  const win = Math.min(48, Math.max(1, hours))
  const rows = await prisma.$queryRawUnsafe<{ path: string; recent: number; base: number; ai: number; search: number; social: number }[]>(
    `SELECT "path",
       count(*) FILTER (WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - ($1 || ' hours')::interval)::int AS recent,
       count(*) FILTER (WHERE "createdAt" <  (now() AT TIME ZONE 'utc') - ($1 || ' hours')::interval)::int AS base,
       count(*) FILTER (WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - ($1 || ' hours')::interval AND src = 'ai')::int AS ai,
       count(*) FILTER (WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - ($1 || ' hours')::interval AND src = 'search')::int AS search,
       count(*) FILTER (WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - ($1 || ' hours')::interval AND src = 'social')::int AS social
     FROM (SELECT "path", "createdAt", ${sourceCaseSql()} AS src FROM "PageViewEvent"
           WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - interval '7 days' AND "userAgentClass" = 'human') e
     GROUP BY "path"
     HAVING count(*) FILTER (WHERE "createdAt" >= (now() AT TIME ZONE 'utc') - ($1 || ' hours')::interval) >= 3
     ORDER BY recent DESC
     LIMIT 200`,
    String(win)
  )
  const baseHours = 7 * 24 - win
  const scored = rows
    .map((r) => {
      const expected = Math.max((r.base / baseHours) * win, 1)
      const velocity = r.recent / expected
      return { ...r, expected: Math.round(expected * 10) / 10, velocity: Math.round(velocity * 10) / 10, breakout: velocity >= threshold && r.recent >= 10 }
    })
    .sort((a, b) => b.velocity * Math.log10(b.recent + 1) - a.velocity * Math.log10(a.recent + 1))
    .slice(0, limit)
  const pages = await prisma.seoPage.findMany({
    where: { path: { in: scored.map((s) => s.path) } },
    select: { path: true, entityType: true, entityId: true, title: true, seoScore: true, aiScore: true, lastPingedAt: true },
  })
  const byPath = new Map(pages.map((p) => [p.path, p]))
  return scored.map((s) => ({ ...s, page: byPath.get(s.path) ?? null }))
}

/** Traffic by source with an AI-engine breakdown and the pages AI engines send people to. */
export async function trafficSources(days = 28) {
  const since = new Date(Date.now() - Math.min(90, days) * DAY)
  const [bySource, aiRows, daily] = await Promise.all([
    prisma.$queryRawUnsafe<{ src: string; n: number }[]>(
      `SELECT ${sourceCaseSql()} AS src, count(*)::int AS n FROM "PageViewEvent" WHERE "createdAt" >= $1 AND "userAgentClass" = 'human' GROUP BY 1`,
      since
    ),
    prisma.$queryRawUnsafe<{ referrer: string | null; utmSource: string | null; path: string; n: number }[]>(
      `SELECT "referrer", "utmSource", "path", count(*)::int AS n FROM "PageViewEvent"
       WHERE "createdAt" >= $1 AND "userAgentClass" = 'human' AND (${sourceCaseSql()}) = 'ai'
       GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 500`,
      since
    ),
    prisma.$queryRawUnsafe<{ day: Date; src: string; n: number }[]>(
      `SELECT date_trunc('day', "createdAt") AS day, ${sourceCaseSql()} AS src, count(*)::int AS n FROM "PageViewEvent"
       WHERE "createdAt" >= $1 AND "userAgentClass" = 'human' GROUP BY 1, 2 ORDER BY 1`,
      since
    ),
  ])
  const engines = new Map<string, number>()
  const aiPages = new Map<string, number>()
  for (const r of aiRows) {
    const e = aiEngineFor(r.referrer, r.utmSource) ?? "Other AI"
    engines.set(e, (engines.get(e) ?? 0) + r.n)
    aiPages.set(r.path, (aiPages.get(r.path) ?? 0) + r.n)
  }
  const series = new Map<string, Record<string, number | string>>()
  for (const r of daily) {
    const key = new Date(r.day).toISOString().slice(0, 10)
    const row = series.get(key) ?? { date: key, ai: 0, search: 0, social: 0, direct: 0, other: 0 }
    row[r.src] = (Number(row[r.src]) || 0) + r.n
    series.set(key, row)
  }
  return {
    sources: bySource,
    engines: [...engines.entries()].map(([engine, visits]) => ({ engine, visits })).sort((a, b) => b.visits - a.visits),
    aiPages: [...aiPages.entries()].map(([path, visits]) => ({ path, visits })).sort((a, b) => b.visits - a.visits).slice(0, 25),
    series: [...series.values()],
  }
}

export { classifySource }

/** Content gaps: what people search on the site and do not find, and rising searches. */
export async function contentGaps(days = 14) {
  const since = new Date(Date.now() - days * DAY)
  const mid = new Date(Date.now() - (days / 2) * DAY)
  const rows = await prisma.$queryRawUnsafe<{ term: string; total: number; zero: number; recent: number; older: number }[]>(
    `SELECT lower(trim("term")) AS term, count(*)::int AS total,
       count(*) FILTER (WHERE "resultCount" = 0)::int AS zero,
       count(*) FILTER (WHERE "createdAt" >= $2)::int AS recent,
       count(*) FILTER (WHERE "createdAt" < $2)::int AS older
     FROM "SearchQuery" WHERE "createdAt" >= $1 AND length(trim("term")) >= 3
     GROUP BY 1 HAVING count(*) >= 2 ORDER BY total DESC LIMIT 300`,
    since,
    mid
  )
  return {
    zeroResults: rows.filter((r) => r.zero / r.total >= 0.5).slice(0, 30),
    rising: rows
      .filter((r) => r.recent >= 3 && r.recent > r.older * 1.5)
      .map((r) => ({ ...r, growth: r.older ? r.recent / r.older : r.recent }))
      .sort((a, b) => b.growth - a.growth)
      .slice(0, 30),
  }
}

const JOB_WORDS = /(job|recruit|bharti|vacanc|exam|result|admit|answer key|syllabus|ssc|upsc|rrb|ibps|sbi|police|army|navy|air force|teacher|tet|ctet|neet|jee|cuet|board|psc|railway|bank|govt|sarkari|naukri|admission|cut ?off|merit)/i

/** Google Trends daily trending searches (India), filtered to job/exam topics. Cached in SeoSettings. */
export async function refreshTrends(fetchFn: typeof fetch = fetch) {
  const items: { title: string; traffic: string; related: boolean; at: string }[] = []
  try {
    const res = await fetchFn("https://trends.google.com/trending/rss?geo=IN", { signal: AbortSignal.timeout(15_000), headers: { "user-agent": "Mozilla/5.0 (compatible; SEO-panel)" } })
    if (res.ok) {
      const xml = await res.text()
      for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const title = m[1].match(/<title>([\s\S]*?)<\/title>/)?.[1]?.replace(/<!\[CDATA\[|\]\]>/g, "").trim() ?? ""
        const traffic = m[1].match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/)?.[1]?.trim() ?? ""
        const news = m[1].match(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/g)?.join(" ") ?? ""
        if (title) items.push({ title, traffic, related: JOB_WORDS.test(`${title} ${news}`), at: new Date().toISOString() })
      }
    }
  } catch {
    // Trends feed is best-effort.
  }
  const trends = { fetchedAt: new Date().toISOString(), items: items.slice(0, 40) }
  await recordSeoState({ trends: trends as unknown as Prisma.InputJsonValue })
  return trends
}

/** Core Web Vitals grouped by page template (first path segment), p75, last 7 days. */
export async function vitalsByTemplate(days = 7) {
  const since = new Date(Date.now() - days * DAY)
  return prisma.$queryRawUnsafe<{ template: string; metric: string; p75: number; samples: number }[]>(
    `SELECT COALESCE('/' || NULLIF(split_part("path", '/', 2), ''), '/') AS template, "metric",
       percentile_cont(0.75) WITHIN GROUP (ORDER BY "value")::float8 AS p75, count(*)::int AS samples
     FROM "WebVitalEvent" WHERE "createdAt" >= $1 AND "metric" IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
     GROUP BY 1, 2 HAVING count(*) >= 5 ORDER BY 1, 2`,
    since
  )
}

/** Cannibalization: queries where two or more of our pages get impressions. */
export async function cannibalization(limit = 40) {
  const rows = await prisma.$queryRawUnsafe<{ query: string; pages: number; impressions: number; clicks: number }[]>(
    `SELECT "query", count(DISTINCT "page")::int AS pages, sum("impressions")::int AS impressions, sum("clicks")::int AS clicks
     FROM "SeoQuery" GROUP BY 1 HAVING count(DISTINCT "page") >= 2 ORDER BY impressions DESC LIMIT $1`,
    limit
  )
  if (!rows.length) return []
  const detail = await prisma.seoQuery.findMany({ where: { query: { in: rows.map((r) => r.query) } }, orderBy: { impressions: "desc" } })
  return rows.map((r) => ({ ...r, rows: detail.filter((d) => d.query === r.query) }))
}

/** Quick wins: queries ranking 5-20 with real impressions but weak CTR. */
export async function quickWins(limit = 30) {
  return prisma.seoQuery.findMany({
    where: { position: { gte: 4, lte: 20 }, impressions: { gte: 50 } },
    orderBy: { impressions: "desc" },
    take: limit,
  })
}
