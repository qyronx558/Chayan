import { createSign } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { siteBase } from "./indexnow"
import { recordSeoState } from "./settings"
import { cred } from "./credentials"
import { logAndReturn } from "@/lib/log-fallback"

/**
 * Google Search Console sync through a service account (no SDK: a signed JWT and
 * three REST calls). Add the service account's email as a user on the property.
 *
 * Env: GSC_CLIENT_EMAIL, GSC_PRIVATE_KEY (PEM, "\n" escapes allowed), GSC_SITE_URL
 * ("sc-domain:example.com" or "https://example.com/"). Optional GSC_INSPECT_PER_RUN.
 */

const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly"
const DAY = 86_400_000

export function gscConfigured(): boolean {
  return !!(cred("GSC_CLIENT_EMAIL") && cred("GSC_PRIVATE_KEY") && cred("GSC_SITE_URL"))
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")
}

export function signJwt(clientEmail: string, privateKey: string, scope: string = SEARCH_CONSOLE_SCOPE, now = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const claims = b64url(JSON.stringify({ iss: clientEmail, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))
  const signer = createSign("RSA-SHA256")
  signer.update(`${header}.${claims}`)
  return `${header}.${claims}.${b64url(signer.sign(privateKey.replace(/\\n/g, "\n")))}`
}

export async function accessToken(fetchFn: typeof fetch, scope?: string): Promise<string> {
  const jwt = signJwt(cred("GSC_CLIENT_EMAIL")!, cred("GSC_PRIVATE_KEY")!, scope)
  const res = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  })
  if (!res.ok) throw new Error(`Google token request failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`)
  return ((await res.json()) as { access_token: string }).access_token
}

interface GscRow {
  keys?: string[]
  clicks: number
  impressions: number
  ctr: number
  position: number
}

async function query(token: string, body: Record<string, unknown>, fetchFn: typeof fetch): Promise<GscRow[]> {
  const site = encodeURIComponent(cred("GSC_SITE_URL")!)
  const res = await fetchFn(`https://www.googleapis.com/webmasters/v3/sites/${site}/searchAnalytics/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Search Console query failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`)
  return ((await res.json()) as { rows?: GscRow[] }).rows ?? []
}

const ymd = (d: Date) => d.toISOString().slice(0, 10)

/** Full URL → site path ("/apply/x"). Other hosts return null. */
export function toPath(url: string, base = siteBase()): string | null {
  try {
    const u = new URL(url)
    const b = new URL(base)
    if (u.host.replace(/^www\./, "") !== b.host.replace(/^www\./, "")) return null
    return u.pathname.replace(/\/+$/, "") || "/"
  } catch {
    return null
  }
}

export interface GscSyncResult {
  ok: boolean
  skipped?: string
  pages: number
  queries: number
  inspected: number
  totals?: { clicks: number; impressions: number; ctr: number; position: number }
  error?: string
}

export async function syncSearchConsole(fetchFn: typeof fetch = fetch): Promise<GscSyncResult> {
  if (!gscConfigured()) return { ok: false, skipped: "Search Console is not connected (set GSC_CLIENT_EMAIL, GSC_PRIVATE_KEY, GSC_SITE_URL)", pages: 0, queries: 0, inspected: 0 }
  const token = await accessToken(fetchFn)
  // Search Console data lags ~2 days.
  const end = new Date(Date.now() - 2 * DAY)
  const start = new Date(end.getTime() - 27 * DAY)
  const range = { startDate: ymd(start), endDate: ymd(end) }

  // Network first, database after (no DB connection held open during the API calls).
  const [byDate, byPage, byQueryPage, byAppearance] = await Promise.all([
    query(token, { ...range, dimensions: ["date"], rowLimit: 100 }, fetchFn),
    query(token, { ...range, dimensions: ["page"], rowLimit: 5000 }, fetchFn),
    query(token, { ...range, dimensions: ["query", "page"], rowLimit: 2500 }, fetchFn),
    query(token, { ...range, dimensions: ["searchAppearance"], rowLimit: 50 }, fetchFn).catch(() => [] as GscRow[]),
  ])

  const totals = byDate.reduce(
    (t, r) => ({ clicks: t.clicks + r.clicks, impressions: t.impressions + r.impressions, posSum: t.posSum + r.position * r.impressions }),
    { clicks: 0, impressions: 0, posSum: 0 }
  )
  const summaryTotals = {
    clicks: totals.clicks,
    impressions: totals.impressions,
    ctr: totals.impressions ? totals.clicks / totals.impressions : 0,
    position: totals.impressions ? totals.posSum / totals.impressions : 0,
  }

  // Page metrics → SeoPage (one UPDATE … FROM VALUES per 500 rows, reset the rest).
  const pageRows = byPage.map((r) => ({ path: toPath(r.keys?.[0] ?? ""), ...r })).filter((r): r is typeof r & { path: string } => !!r.path)
  await prisma.$executeRawUnsafe(`UPDATE "SeoPage" SET "gscClicks" = 0, "gscImpressions" = 0, "gscCtr" = NULL, "gscPosition" = NULL WHERE "gscImpressions" > 0`)
  for (let i = 0; i < pageRows.length; i += 500) {
    const chunk = pageRows.slice(i, i + 500)
    const values = chunk.map((r) => Prisma.sql`(${r.path}, ${Math.round(r.clicks)}::int, ${Math.round(r.impressions)}::int, ${r.ctr}::float8, ${r.position}::float8)`)
    await prisma.$executeRaw`
      UPDATE "SeoPage" s SET "gscClicks" = v.c, "gscImpressions" = v.i, "gscCtr" = v.ctr, "gscPosition" = v.pos
      FROM (VALUES ${Prisma.join(values)}) AS v(path, c, i, ctr, pos) WHERE s."path" = v.path`
  }

  // Query × page → SeoQuery (replaced wholesale; small, capped table).
  const queryRows = byQueryPage
    .map((r) => ({ query: (r.keys?.[0] ?? "").slice(0, 300), page: toPath(r.keys?.[1] ?? "") ?? (r.keys?.[1] ?? "").slice(0, 500), clicks: Math.round(r.clicks), impressions: Math.round(r.impressions), ctr: r.ctr, position: r.position }))
    .filter((r) => r.query)
  await prisma.$transaction([prisma.seoQuery.deleteMany({}), prisma.seoQuery.createMany({ data: queryRows })])

  // Tracked keywords pick up their numbers from the query table.
  const keywords = await prisma.seoKeyword.findMany({ select: { id: true, keyword: true } })
  for (const k of keywords) {
    const kw = k.keyword.toLowerCase()
    const hits = queryRows.filter((q) => q.query.toLowerCase() === kw)
    const impressions = hits.reduce((s, h) => s + h.impressions, 0)
    await prisma.seoKeyword.update({
      where: { id: k.id },
      data: {
        clicks: hits.reduce((s, h) => s + h.clicks, 0),
        impressions,
        position: impressions ? hits.reduce((s, h) => s + h.position * h.impressions, 0) / impressions : null,
        rankingPages: new Set(hits.map((h) => h.page)).size,
      },
    })
  }

  const inspected = await inspectTopPages(token, fetchFn).catch(logAndReturn("seo/gsc", 0))

  await recordSeoState({
    lastGscAt: new Date(),
    gscSummary: {
      range,
      totals: summaryTotals,
      series: byDate.map((r) => ({ date: r.keys?.[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })),
      appearance: byAppearance.map((r) => ({ type: r.keys?.[0], clicks: r.clicks, impressions: r.impressions })),
    } as Prisma.InputJsonValue,
  })
  return { ok: true, pages: pageRows.length, queries: queryRows.length, inspected, totals: summaryTotals }
}

/** URL Inspection API (2,000/day quota): index status for the most visited pages, re-checked weekly. */
async function inspectTopPages(token: string, fetchFn: typeof fetch): Promise<number> {
  const perRun = Math.min(200, Math.max(0, Number(process.env.GSC_INSPECT_PER_RUN ?? 40)))
  if (!perRun) return 0
  const weekAgo = new Date(Date.now() - 7 * DAY)
  const pages = await prisma.seoPage.findMany({
    where: { live: true, OR: [{ indexCheckedAt: null }, { indexCheckedAt: { lt: weekAgo } }] },
    orderBy: [{ views7d: "desc" }, { gscImpressions: "desc" }],
    take: perRun,
    select: { id: true, path: true },
  })
  const base = siteBase()
  const results: { id: string; status: string }[] = []
  for (const p of pages) {
    const res = await fetchFn("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ inspectionUrl: `${base}${p.path}`, siteUrl: cred("GSC_SITE_URL") }),
    })
    if (res.status === 429) break
    if (!res.ok) continue
    const json = (await res.json()) as { inspectionResult?: { indexStatusResult?: { coverageState?: string; verdict?: string } } }
    const r = json.inspectionResult?.indexStatusResult
    results.push({ id: p.id, status: (r?.coverageState || r?.verdict || "Unknown").slice(0, 120) })
  }
  const now = new Date()
  for (const r of results) await prisma.seoPage.update({ where: { id: r.id }, data: { indexStatus: r.status, indexCheckedAt: now } })
  return results.length
}
