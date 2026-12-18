import { prisma } from "@/lib/prisma";
import { evaluateHealth } from "./health";
import { findDuplicateGroups } from "./parse";
import { percentileFromHistogram } from "./vitals-buckets";
import { bucketize, dayCountsOf, spark, sum, totalOf, type Timeline } from "./buckets";
import { NO_DATA } from "./display";
import { errorLogsPerDay, lcpHistogram, type AnalyticsDayRow, type Period } from "./queries";
import { deltaPct, type AlertRuleItem, type HealthItem, type KpiItem, type MonitoringPayload, type OverviewPayload } from "./types";

const DAY_MS = 86_400_000;

export interface MonitoringInput {
  timeline: Timeline
  traffic: AnalyticsDayRow[]
  overview: OverviewPayload
  now: Date
}

export async function monitoringSection({ timeline, traffic, overview, now }: MonitoringInput): Promise<MonitoringPayload> {
  const { current, previous } = timeline;
  const [health, perf, activity, alerts, errorsBefore] = await Promise.all([
    healthChecks(current, overview, now),
    perfPoints(timeline, traffic),
    recentActivity(current),
    alertRules(),
    errorLogsPerDay(previous),
  ]);
  const openIssues = health.filter((h) => h.status !== "ok").length;
  const errors = sum(perf.map((p) => p.errors));
  const latencies = perf.map((p) => p.latency).filter((v): v is number => v !== null);
  const worstLcp = latencies.length > 0 ? Math.max(...latencies) : null;
  const lastRun = await prisma.crawlerRun.findFirst({ orderBy: { startedAt: "desc" }, select: { startedAt: true, errors: true } });

  const kpis: KpiItem[] = [
    { key: "latency", label: "Page load (LCP p75)", value: worstLcp ?? 0, display: worstLcp === null ? NO_DATA : `${worstLcp}ms`, sub: "slowest bucket in period", deltaPct: null, spark: latencies.slice(-12) },
    { key: "errors", label: "Logged errors", value: errors, sub: "server error log entries", deltaPct: deltaPct(errors, totalOf(errorsBefore)), spark: spark(perf.map((p) => p.errors)) },
    crawlerKpi(lastRun),
    { key: "issues", label: "Open issues", value: openIssues, sub: `${health.filter((h) => h.status === "critical").length} critical`, deltaPct: null, spark: [] },
  ];
  return { kpis, health, openIssues, perf, activity, alerts };
}

function crawlerKpi(lastRun: { startedAt: Date; errors: number } | null): KpiItem {
  const base = { key: "crawler", label: "Last crawler run", deltaPct: null, spark: [] };
  if (!lastRun) return { ...base, value: 0, display: NO_DATA, sub: "no runs yet" };
  const healthy = lastRun.errors === 0;
  return { ...base, value: healthy ? 100 : 0, display: healthy ? "OK" : `${lastRun.errors} errors`, sub: lastRun.startedAt.toLocaleDateString("en-IN") };
}

async function perfPoints(timeline: Timeline, traffic: AnalyticsDayRow[]) {
  const [histogram, errorLogs] = await Promise.all([lcpHistogram(timeline.current), errorLogsPerDay(timeline.current)]);
  const errors = bucketize(errorLogs, timeline.current, timeline);
  const human = bucketize(dayCountsOf(traffic, (d) => d.views), timeline.current, timeline);
  const bots = bucketize(dayCountsOf(traffic, (d) => d.botViews), timeline.current, timeline);
  return timeline.labels.map((label, i) => {
    const bucketRows = histogram.filter((row) => bucketIndexOf(row.day, timeline) === i);
    const latency = percentileFromHistogram("LCP", bucketRows, 0.75);
    const total = human[i] + bots[i];
    return { label, latency, errors: errors[i], botShare: total > 0 ? Math.round((bots[i] / total) * 1000) / 10 : 0 };
  });
}

function bucketIndexOf(day: string, timeline: Timeline): number {
  const daysFromEnd = Math.floor((timeline.current.until.getTime() - new Date(`${day}T00:00:00Z`).getTime() - 1) / DAY_MS);
  return timeline.count - 1 - Math.floor(daysFromEnd / timeline.size);
}

async function healthChecks(period: Period, overview: OverviewPayload, now: Date): Promise<HealthItem[]> {
  const [expiringSoon, sampleLinks, bulkLogs, lastRun, titleDuplicates, sitemapOk, stored] = await Promise.all([
    prisma.job.count({ where: { lastDate: { gte: now, lte: new Date(now.getTime() + 3 * DAY_MS) } } }),
    prisma.job.findMany({ where: { applyLink: { not: null } }, select: { applyLink: true }, take: 40 }),
    prisma.log.findMany({ where: { action: "BULK_CREATE", createdAt: { gte: period.since } }, select: { details: true }, take: 200 }),
    prisma.crawlerRun.findFirst({ orderBy: { startedAt: "desc" }, select: { startedAt: true, errors: true } }),
    prisma.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM (SELECT 1 FROM "Job" GROUP BY lower(trim("title")) HAVING count(*) > 1) d`,
    isSitemapReachable(),
    prisma.healthCheckResult.findMany({}),
  ]);
  const brokenLinks = sampleLinks.filter((l) => {
    const url = (l.applyLink ?? "").trim();
    return url !== "" && !/^https?:\/\/.+\..+/.test(url);
  }).length;
  const health = evaluateHealth({
    perJobViews: sum(overview.categories.map((c) => c.views)),
    siteViews: overview.trend[0]?.total ?? 0,
    brokenLinks,
    checkedLinks: sampleLinks.length,
    failedImports: bulkLogs.filter((l) => /errors=[1-9]/i.test(l.details ?? "")).length,
    duplicateGroups: findDuplicateGroups(overview.categories.map((c) => c.name)).length,
    expiringSoon,
    crawlerLastRunAt: lastRun?.startedAt.toISOString() ?? null,
    crawlerErrors: lastRun?.errors ?? 0,
    sitemapOk,
    duplicateContentGroups: titleDuplicates[0]?.n ?? 0,
    nowIso: now.toISOString(),
  });
  return withStoredResults(health, stored);
}

function withStoredResults(health: HealthItem[], stored: Array<{ key: string; status: string; detail: string | null; checkedAt: Date }>): HealthItem[] {
  const storedByKey = new Map(stored.map((row) => [row.key, row]));
  for (const item of health) {
    const result = storedByKey.get(item.key);
    if (result?.status !== "ok" && result?.status !== "warning" && result?.status !== "critical") continue;
    item.status = result.status;
    if (result.detail) item.detail = result.detail;
    item.checkedAt = result.checkedAt.toISOString();
  }
  return health;
}

async function isSitemapReachable(): Promise<boolean> {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  try {
    const response = await fetch(`${base}/sitemap.xml`, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    return response.ok;
  } catch (error) {
    console.error(`[analytics] Sitemap check of ${base}/sitemap.xml failed:`, error);
    return false;
  }
}

async function recentActivity(period: Period) {
  const since = { gte: period.since };
  const [failedLogins, bulkEvents, errorEvents] = await Promise.all([
    prisma.log.findMany({ where: { action: { in: ["LOGIN_FAILED", "ADMIN_LOGIN_FAILED"] }, createdAt: since }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.log.findMany({ where: { action: { startsWith: "BULK" }, createdAt: since }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.log.findMany({ where: { action: { contains: "ERROR" }, createdAt: since }, orderBy: { createdAt: "desc" }, take: 4 }),
  ]);
  return [
    ...failedLogins.map((l) => activityItem(l, "Failed admin login", l.details ?? "Sign-in attempt rejected.")),
    ...bulkEvents.map((l) => activityItem(l, `${l.action} · ${l.entity}`)),
    ...errorEvents.map((l) => activityItem(l, l.action)),
  ].slice(0, 10);
}

function activityItem(log: { id: string; details: string | null; createdAt: Date }, title: string, detail = log.details ?? "") {
  return { id: log.id, title, detail, createdAt: log.createdAt.toISOString(), href: "/admin/logs" };
}

async function alertRules(): Promise<AlertRuleItem[]> {
  const rules = await prisma.alertRule.findMany({ orderBy: { createdAt: "asc" } });
  return rules.map((r) => ({
    id: r.id,
    metric: r.metric,
    threshold: r.threshold,
    channels: r.channels as AlertRuleItem["channels"],
    enabled: r.enabled,
  }));
}
