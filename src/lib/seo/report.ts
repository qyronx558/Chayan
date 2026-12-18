import { Resend } from "resend"
import { prisma } from "@/lib/prisma"
import { siteBase } from "./indexnow"
import { getSeoSettings, recordSeoState } from "./settings"
import { cred } from "./credentials"
import { logAndReturn } from "@/lib/log-fallback"

/** Site-wide numbers for the Overview tab and the weekly report (aggregates only, no row loads). */
export async function seoOverview() {
  const [byType, totals, issueRows, top, worst] = await Promise.all([
    prisma.seoPage.groupBy({
      by: ["entityType"],
      where: { live: true },
      _count: { _all: true },
      _avg: { seoScore: true, aiScore: true },
      _sum: { views7d: true, aiVisits7d: true, searchVisits7d: true, gscClicks: true, gscImpressions: true },
    }),
    prisma.seoPage.aggregate({
      where: { live: true },
      _count: { _all: true },
      _avg: { seoScore: true, aiScore: true },
      _sum: { views7d: true, views24h: true, aiVisits7d: true, searchVisits7d: true, socialVisits7d: true, gscClicks: true, gscImpressions: true },
    }),
    prisma.$queryRawUnsafe<{ rule: string; severity: string; area: string; pages: number }[]>(
      `SELECT i->>'rule' AS rule, i->>'severity' AS severity, i->>'area' AS area, count(*)::int AS pages
       FROM "SeoPage", jsonb_array_elements(COALESCE("issues", '[]'::jsonb)) i
       WHERE "live" = true GROUP BY 1, 2, 3 ORDER BY CASE i->>'severity' WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END, pages DESC`
    ),
    prisma.seoPage.findMany({ where: { live: true }, orderBy: { views7d: "desc" }, take: 8, select: { path: true, title: true, views7d: true, seoScore: true, aiScore: true, entityType: true, entityId: true } }),
    prisma.seoPage.findMany({
      where: { live: true, criticalCount: { gt: 0 } },
      orderBy: [{ views7d: "desc" }, { gscImpressions: "desc" }],
      take: 8,
      select: { path: true, title: true, views7d: true, seoScore: true, criticalCount: true, entityType: true, entityId: true },
    }),
  ])
  const critPages = await prisma.seoPage.count({ where: { live: true, criticalCount: { gt: 0 } } })
  const n = totals._count._all
  const avgSeo = Math.round(totals._avg.seoScore ?? 0)
  const health = n ? Math.round(Math.max(0, avgSeo - (critPages / n) * 30)) : 0
  const eeat = await eeatCoverage()
  return {
    pages: n,
    health,
    avgSeo,
    avgAi: Math.round(totals._avg.aiScore ?? 0),
    criticalPages: critPages,
    traffic: totals._sum,
    byType: byType.map((t) => ({
      type: t.entityType,
      pages: t._count._all,
      avgSeo: Math.round(t._avg.seoScore ?? 0),
      avgAi: Math.round(t._avg.aiScore ?? 0),
      views7d: t._sum.views7d ?? 0,
      aiVisits7d: t._sum.aiVisits7d ?? 0,
      searchVisits7d: t._sum.searchVisits7d ?? 0,
      gscClicks: t._sum.gscClicks ?? 0,
    })),
    issues: issueRows,
    top,
    worst,
    eeat,
  }
}

/** E-E-A-T coverage: share of live content with an official source and a human review. */
export async function eeatCoverage() {
  const [jobs, jobsSourced, jobsReviewed, blogs, blogsAuthored] = await Promise.all([
    prisma.job.count({ where: { moderation: "APPROVED" } }),
    prisma.job.count({ where: { moderation: "APPROVED", OR: [{ officialNotification: { not: null } }, { officialWebsite: { not: null } }] } }),
    prisma.job.count({ where: { moderation: "APPROVED", reviewedById: { not: null } } }),
    prisma.blogPost.count({ where: { published: true } }),
    prisma.blogPost.count({ where: { published: true, NOT: { author: "ChayanJobs Team" } } }),
  ])
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
  return {
    jobsWithOfficialSource: pct(jobsSourced, jobs),
    jobsHumanReviewed: pct(jobsReviewed, jobs),
    blogsWithNamedAuthor: pct(blogsAuthored, blogs),
  }
}

/** Weekly report to the configured email and/or the Telegram alert channel. */
export async function sendWeeklyReport(force = false) {
  const settings = await getSeoSettings()
  if (!force && !settings.reportEnabled) return { sent: false, reason: "Weekly report is off" }
  const weekAgo = Date.now() - 6.5 * 86_400_000
  if (!force && settings.lastReportAt && settings.lastReportAt.getTime() > weekAgo) return { sent: false, reason: "Already sent this week" }
  // The scheduled runner (GitHub Actions) has no RESEND_API_KEY: ask the live site, which has it, to send.
  if (settings.reportEmail && !process.env.RESEND_API_KEY && !process.env.VERCEL && process.env.CRON_SECRET && !/localhost|127\.0\.0\.1/.test(siteBase())) {
    const res = await fetch(`${siteBase()}/api/cron/seo?tasks=report`, {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      signal: AbortSignal.timeout(60_000),
    }).catch(logAndReturn("seo/report", null))
    const body = (await res?.json().catch(() => null)) as { results?: { report?: { result?: unknown } } } | null
    if (res?.ok && body?.results?.report?.result) return body.results.report.result as { sent: boolean; channels?: string[]; reason?: string }
  }
  const o = await seoOverview()
  const t = o.traffic
  const lines = [
    `SEO weekly report - ${siteBase()}`,
    `Health ${o.health}/100 · SEO ${o.avgSeo} · AI readiness ${o.avgAi} · ${o.pages} live pages`,
    `Critical pages: ${o.criticalPages}`,
    `Views (7d): ${t.views7d ?? 0} · search ${t.searchVisits7d ?? 0} · AI ${t.aiVisits7d ?? 0} · social ${t.socialVisits7d ?? 0}`,
    `Search Console (28d): ${t.gscClicks ?? 0} clicks / ${t.gscImpressions ?? 0} impressions`,
    "",
    "Top issues:",
    ...o.issues.slice(0, 6).map((i) => `- [${i.severity}] ${i.rule}: ${i.pages} pages`),
    "",
    "Most viewed:",
    ...o.top.slice(0, 5).map((p) => `- ${p.title} (${p.views7d} views, SEO ${p.seoScore})`),
    "",
    `Open the panel: ${siteBase()}/admin/seo`,
  ]
  const text = lines.join("\n")
  const sentTo: string[] = []
  if (settings.reportEmail && process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY)
    const { error } = await resend.emails.send({
      from: `ChayanJobs <${process.env.RESEND_FROM_EMAIL || "noreply@chayanjobs.com"}>`,
      to: settings.reportEmail,
      subject: `SEO weekly: health ${o.health}/100, ${o.criticalPages} critical pages`,
      text,
    })
    if (!error) sentTo.push("email")
  }
  if (cred("TELEGRAM_BOT_TOKEN") && cred("TELEGRAM_CHAT_ID")) {
    const res = await fetch(`https://api.telegram.org/bot${cred("TELEGRAM_BOT_TOKEN")}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: cred("TELEGRAM_CHAT_ID"), text: text.slice(0, 4000) }),
    }).catch(logAndReturn("seo/report", null))
    if (res?.ok) sentTo.push("telegram")
  }
  if (sentTo.length) await recordSeoState({ lastReportAt: new Date() })
  return { sent: sentTo.length > 0, channels: sentTo, reason: sentTo.length ? undefined : "No channel configured (report email + RESEND_API_KEY, or TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID)" }
}
