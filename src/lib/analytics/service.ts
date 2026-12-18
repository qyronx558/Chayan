import { prisma } from "@/lib/prisma";
import { buildInsights } from "./insights";
import { findDuplicateGroups, normalizeCategory } from "./parse";
import { monitoringSection } from "./monitoring";
import { formatCount, NO_DATA } from "./display";
import { bucketize, dayCountsOf, series, spark, sum, timelineFor, totalOf, type Timeline } from "./buckets";
import {
  analyticsDays,
  createdPerDay,
  jobViewsByCategory,
  mostViewedJobs,
  topLandingPages,
  topSearchTerms,
  viewsByEntityType,
  visitorsBySource,
  weeklyHeatmapIst,
  type AnalyticsDayRow,
  type CreatedTable,
  type DayCounts,
  type Period,
} from "./queries";
import {
  deltaPct,
  rangeDays,
  type AcquisitionPayload,
  type AnalyticsPayload,
  type AnalyticsRangeKey,
  type AudiencePayload,
  type ContentPayload,
  type KpiItem,
  type MinePayload,
  type OverviewPayload,
  type PopularJob,
} from "./types";

const GA_HINT = "see Google Analytics";

type TrafficDays = AnalyticsDayRow[];

interface Traffic {
  current: TrafficDays;
  previous: TrafficDays;
}

const CONTENT_MODULES: Array<{ key: string; label: string; table: CreatedTable; entityType: string }> = [
  { key: "jobs", label: "Gov jobs", table: "Job", entityType: "JOB" },
  { key: "results", label: "Results", table: "Result", entityType: "RESULT" },
  { key: "admitCards", label: "Admit cards", table: "AdmitCard", entityType: "ADMIT_CARD" },
  { key: "answerKeys", label: "Answer keys", table: "AnswerKey", entityType: "ANSWER_KEY" },
  { key: "admissions", label: "Admissions", table: "Admission", entityType: "ADMISSION" },
  { key: "syllabus", label: "Syllabus", table: "Syllabus", entityType: "SYLLABUS" },
  { key: "blog", label: "Blog", table: "BlogPost", entityType: "BLOG" },
  { key: "privateJobs", label: "Private jobs", table: "PrivateJob", entityType: "PRIVATE_JOB" },
];

const SOURCE_LABELS: Array<{ key: string; label: string }> = [
  { key: "search", label: "Organic search" },
  { key: "direct", label: "Direct" },
  { key: "social", label: "Social & messaging" },
  { key: "ai", label: "AI assistants" },
  { key: "other", label: "Referral" },
];

export async function getAnalytics(range: AnalyticsRangeKey): Promise<AnalyticsPayload> {
  const now = new Date();
  const timeline = timelineFor(rangeDays(range), now);
  const traffic: Traffic = {
    current: await analyticsDays(timeline.current),
    previous: await analyticsDays(timeline.previous),
  };
  const overview = await overviewSection(timeline, traffic);
  const [audience, content, acquisition, monitoring] = await Promise.all([
    audienceSection(timeline, traffic, now),
    contentSection(timeline, overview),
    acquisitionSection(timeline),
    monitoringSection({ timeline, traffic: traffic.current, overview, now }),
  ]);
  return { range, generatedAt: now.toISOString(), overview, audience, content, acquisition, monitoring };
}

interface CreatedCounts {
  current: DayCounts;
  previous: DayCounts;
}

async function createdCounts(table: CreatedTable, timeline: Timeline): Promise<CreatedCounts> {
  const [current, previous] = await Promise.all([createdPerDay(table, timeline.current), createdPerDay(table, timeline.previous)]);
  return { current, previous };
}

async function overviewSection(timeline: Timeline, traffic: Traffic): Promise<OverviewPayload> {
  const { current, previous } = timeline;
  const [created, totals, statusDonut, categories, popular] = await Promise.all([
    overviewCreatedCounts(timeline),
    overviewTotals(),
    jobStatusDonut(),
    categoryBars(current),
    popularJobs(current),
  ]);
  const views = bucketize(dayCountsOf(traffic.current, (d) => d.views), current, timeline);
  const viewsBefore = bucketize(dayCountsOf(traffic.previous, (d) => d.views), previous, timeline);
  const visitors = bucketize(dayCountsOf(traffic.current, (d) => d.visitors), current, timeline);
  const visitorsBefore = bucketize(dayCountsOf(traffic.previous, (d) => d.visitors), previous, timeline);
  const kpis: KpiItem[] = [
    createdKpi(timeline, { key: "active-jobs", label: "Active jobs", value: totals.activeJobs, sub: `of ${formatCount(totals.jobs)} total`, counts: created.jobs }),
    createdKpi(timeline, { key: "users", label: "Total users", value: totals.users, sub: `${formatCount(totalOf(created.users.current))} new in period`, counts: created.users }),
    createdKpi(timeline, { key: "results", label: "Results", value: totals.results, sub: `${formatCount(totalOf(created.results.current))} added in period`, counts: created.results }),
    { key: "views", label: "Total views", value: sum(views), sub: "human page views", deltaPct: deltaPct(sum(views), sum(viewsBefore)), spark: spark(views) },
    createdKpi(timeline, { key: "bookmarks", label: "Bookmarks", value: totals.bookmarks, sub: `${formatCount(totalOf(created.bookmarks.current))} new in period`, counts: created.bookmarks }),
  ];
  const trend = [
    series(timeline, { key: "views", label: "Views", current: views, previous: viewsBefore }),
    series(timeline, { key: "visitors", label: "Visitors", current: visitors, previous: visitorsBefore }),
    series(timeline, { key: "jobs", label: "Jobs published", current: bucketize(created.jobs.current, current, timeline), previous: bucketize(created.jobs.previous, previous, timeline) }),
  ];
  const insights = buildInsights({
    views: sum(views),
    signups: totalOf(created.users.current),
    perJobViews: sum(categories.map((c) => c.views)),
    siteViews: sum(views),
    categoryNames: categories.map((c) => c.name),
    categoryJobCounts: categories.map((c) => ({ name: c.name, jobs: c.jobs })),
    totalJobs: totals.jobs,
  });
  return { kpis, insights, trend, statusDonut, categories, popular };
}

async function overviewCreatedCounts(timeline: Timeline) {
  const [jobs, users, results, bookmarks] = await Promise.all([
    createdCounts("Job", timeline),
    createdCounts("User", timeline),
    createdCounts("Result", timeline),
    createdCounts("Bookmark", timeline),
  ]);
  return { jobs, users, results, bookmarks };
}

async function overviewTotals() {
  const [jobs, activeJobs, users, results, bookmarks] = await Promise.all([
    prisma.job.count(),
    prisma.job.count({ where: { status: "ACTIVE" } }),
    prisma.user.count(),
    prisma.result.count(),
    prisma.bookmark.count(),
  ]);
  return { jobs, activeJobs, users, results, bookmarks };
}

interface CreatedKpiInput {
  key: string;
  label: string;
  value: number;
  sub: string;
  counts: CreatedCounts;
}

function createdKpi(timeline: Timeline, { key, label, value, sub, counts }: CreatedKpiInput): KpiItem {
  return {
    key,
    label,
    value,
    sub,
    deltaPct: deltaPct(totalOf(counts.current), totalOf(counts.previous)),
    spark: spark(bucketize(counts.current, timeline.current, timeline)),
  };
}

async function jobStatusDonut() {
  const rows = await prisma.job.groupBy({ by: ["status"], _count: { _all: true } });
  const countOf = (status: string) => rows.find((r) => r.status === status)?._count._all ?? 0;
  return [
    { key: "active", label: "Active", value: countOf("ACTIVE") },
    { key: "expired", label: "Expired", value: countOf("EXPIRED") },
    { key: "upcoming", label: "Upcoming", value: countOf("UPCOMING") },
  ];
}

async function categoryBars(period: Period) {
  const [categories, viewsByCategory] = await Promise.all([
    prisma.category.findMany({ select: { id: true, name: true, _count: { select: { job: true } } }, orderBy: { name: "asc" }, take: 60 }),
    jobViewsByCategory(period),
  ]);
  const duplicates = new Set(findDuplicateGroups(categories.map((c) => c.name)).flat().map(normalizeCategory));
  return categories
    .map((c) => ({
      id: c.id,
      name: c.name,
      jobs: c._count.job,
      views: viewsByCategory.get(c.id) ?? 0,
      suspectDuplicate: duplicates.has(normalizeCategory(c.name)),
    }))
    .sort((a, b) => b.jobs - a.jobs)
    .slice(0, 12);
}

async function popularJobs(period: Period, ownerId?: string): Promise<PopularJob[]> {
  const jobs = await mostViewedJobs(period, 6, ownerId);
  const ids = jobs.map((j) => j.id);
  const [bookmarks, comments] = await Promise.all([
    prisma.bookmark.groupBy({ by: ["jobId"], where: { jobId: { in: ids } }, _count: { _all: true } }),
    prisma.comment.groupBy({ by: ["postId"], where: { postType: "JOB", postId: { in: ids } }, _count: { _all: true } }),
  ]);
  const bookmarksOf = new Map(bookmarks.map((b) => [b.jobId, b._count._all]));
  const commentsOf = new Map(comments.map((c) => [c.postId, c._count._all]));
  return jobs.map((j) => ({
    id: j.id,
    title: j.title,
    slug: j.slug,
    department: j.department ?? "",
    views: j.views,
    bookmarks: bookmarksOf.get(j.id) ?? 0,
    comments: commentsOf.get(j.id) ?? 0,
    href: `/apply/${j.slug}`,
  }));
}

async function audienceSection(timeline: Timeline, traffic: Traffic, now: Date): Promise<AudiencePayload> {
  const days = traffic.current;
  const [funnel, heatmapRows] = await Promise.all([audienceFunnel(timeline.current, sum(days.map((d) => d.visitors))), weeklyHeatmapIst(now)]);
  const heatmap = Array.from({ length: 7 * 24 }, (_, k) => ({ dow: Math.floor(k / 24), hour: k % 24, value: 0 }));
  for (const cell of heatmapRows) heatmap[cell.dow * 24 + cell.hour].value = cell.views;
  const timeOnPageSamples = sum(days.map((d) => d.timeOnPageCount));
  const avgTimeOnPageSec = timeOnPageSamples > 0 ? Math.round(sum(days.map((d) => Number(d.timeOnPageSec))) / timeOnPageSamples) : null;
  return {
    kpis: audienceKpis(timeline, traffic, avgTimeOnPageSec),
    quality: [
      { label: "Human", value: sum(days.map((d) => d.views)) },
      { label: "Bots", value: sum(days.map((d) => d.botViews)) },
    ],
    devices: [
      { key: "mobile", label: "Mobile", value: sum(days.map((d) => d.mobileViews)) },
      { key: "desktop", label: "Desktop", value: sum(days.map((d) => d.desktopViews)) },
      { key: "tablet", label: "Tablet", value: sum(days.map((d) => d.tabletViews)) },
    ],
    funnel,
    states: [],
    heatmap,
    avgTimeOnPageSec,
  };
}

function audienceKpis(timeline: Timeline, traffic: Traffic, avgTimeOnPageSec: number | null): KpiItem[] {
  const days = traffic.current;
  const visitors = sum(days.map((d) => d.visitors));
  const humanViews = sum(days.map((d) => d.views));
  const botViews = sum(days.map((d) => d.botViews));
  const humanShare = humanViews + botViews > 0 ? Math.round((humanViews / (humanViews + botViews)) * 1000) / 10 : 0;
  const visitorBuckets = bucketize(dayCountsOf(days, (d) => d.visitors), timeline.current, timeline);
  return [
    { key: "visitors", label: "Unique visitors", value: visitors, sub: "sessions started", deltaPct: deltaPct(visitors, sum(traffic.previous.map((d) => d.visitors))), spark: spark(visitorBuckets) },
    { key: "human", label: "Human traffic share", value: humanShare, display: `${humanShare}%`, sub: `${formatCount(botViews)} bot hits filtered`, deltaPct: null, spark: [] },
    { key: "returning", label: "Returning visitors", value: 0, display: NO_DATA, sub: GA_HINT, deltaPct: null, spark: [] },
    { key: "time", label: "Time on page", value: avgTimeOnPageSec ?? 0, display: avgTimeOnPageSec === null ? NO_DATA : `${avgTimeOnPageSec}s`, sub: "average, sampled visits", deltaPct: null, spark: [] },
  ];
}

async function audienceFunnel(period: Period, visitors: number) {
  const [entityViews, applyClicks, signups] = await Promise.all([
    viewsByEntityType(period),
    prisma.outboundClick.count({ where: { createdAt: { gte: period.since, lt: period.until } } }),
    prisma.user.count({ where: { createdAt: { gte: period.since, lt: period.until } } }),
  ]);
  const openedJob = (entityViews.get("JOB") ?? 0) + (entityViews.get("PRIVATE_JOB") ?? 0);
  const stepPct = (value: number, of: number, scale = 1000) => (of > 0 ? Math.round((value / of) * scale) / (scale / 100) : null);
  return [
    { key: "visitors", label: "Visitors", value: visitors, stepPct: null },
    { key: "opened", label: "Opened a job", value: openedJob, stepPct: stepPct(openedJob, visitors) },
    { key: "apply", label: "Clicked apply link", value: applyClicks, stepPct: stepPct(applyClicks, openedJob) },
    { key: "signup", label: "Signed up", value: signups, stepPct: stepPct(signups, visitors, 10000) },
  ];
}

async function contentSection(timeline: Timeline, overview: OverviewPayload): Promise<ContentPayload> {
  const [entityViews, searches] = await Promise.all([viewsByEntityType(timeline.current), topSearchTerms(timeline.current, 50)]);
  const modules = await Promise.all(
    CONTENT_MODULES.map(async (m) => {
      const [items, created] = await Promise.all([countRows(m.table), createdPerDay(m.table, timeline.current)]);
      const views = entityViews.get(m.entityType) ?? 0;
      return {
        module: m.key,
        label: m.label,
        items,
        views,
        viewsPerItem: items > 0 ? Math.round((views / items) * 10) / 10 : 0,
        spark: spark(bucketize(created, timeline.current, timeline)),
      };
    })
  );
  return {
    modules,
    demand: demandRows(overview),
    topSearches: searches.slice(0, 8),
    zeroSearches: searches.filter((s) => s.results === 0).slice(0, 8),
  };
}

async function countRows(table: CreatedTable): Promise<number> {
  const [row] = await prisma.$queryRawUnsafe<Array<{ n: number }>>(`SELECT count(*)::int AS n FROM "${table}"`);
  return row?.n ?? 0;
}

function demandRows(overview: OverviewPayload): ContentPayload["demand"] {
  const totalJobs = sum(overview.categories.map((c) => c.jobs));
  const totalViews = sum(overview.categories.map((c) => c.views));
  return overview.categories.slice(0, 10).map((c) => {
    const jobShare = totalJobs > 0 ? (c.jobs / totalJobs) * 100 : 0;
    const viewShare = totalViews > 0 ? (c.views / totalViews) * 100 : 0;
    const gap = Math.round((viewShare - jobShare) * 10) / 10;
    return {
      categoryId: c.id,
      category: c.name,
      jobs: c.jobs,
      jobShare: Math.round(jobShare * 10) / 10,
      views: c.views,
      viewShare: Math.round(viewShare * 10) / 10,
      gap,
      signal: demandSignal(gap),
    };
  });
}

function demandSignal(gap: number): ContentPayload["demand"][number]["signal"] {
  if (gap > 3) return "under";
  if (gap < -3) return "over";
  return "balanced";
}

async function acquisitionSection(timeline: Timeline): Promise<AcquisitionPayload> {
  const [bySource, landing, integrations] = await Promise.all([
    visitorsBySource(timeline.current),
    topLandingPages(timeline.current, 8),
    prisma.integrationSetting.findMany({}),
  ]);
  const byKey = new Map(integrations.map((row) => [row.key, row]));
  const meta: Array<{ key: "gsc" | "adsense" | "telegram"; title: string; description: string }> = [
    { key: "gsc", title: "Google Search Console", description: "Clicks, impressions and index coverage." },
    { key: "adsense", title: "Google AdSense", description: "Revenue, RPM and matched requests." },
    { key: "telegram", title: "Telegram alerts bot", description: "Threshold alerts in your channel." },
  ];
  return {
    sources: SOURCE_LABELS.map(({ key, label }) => ({ key, label, visitors: bySource.get(key) ?? 0 })),
    landing,
    integrations: meta.map((m) => {
      const row = byKey.get(m.key);
      return {
        ...m,
        connected: row?.connected ?? false,
        summary: row?.connected ? integrationSummary(row.metrics) : null,
        updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
      };
    }),
  };
}

function integrationSummary(metrics: unknown): string {
  const values = (metrics ?? {}) as Record<string, string | number | undefined>;
  const parts = [
    values.clicks !== undefined ? `${values.clicks} clicks` : null,
    values.revenue !== undefined ? `${values.revenue} revenue` : null,
    values.channel ? `→ ${values.channel}` : null,
  ].filter(Boolean);
  return parts.join(" · ") || "Connected";
}

export async function getMine(userId: string, range: AnalyticsRangeKey): Promise<MinePayload> {
  const now = new Date();
  const timeline = timelineFor(rangeDays(range), now);
  const perModel = await Promise.all(CONTENT_MODULES.map((m) => myModuleCounts(m.table, userId, timeline.current)));
  const uploads = bucketize(mergeDayCounts(perModel.map((m) => m.created)), timeline.current, timeline);
  const [topJobs, rejected] = await Promise.all([
    popularJobs({ since: new Date(0), until: timeline.current.until }, userId),
    prisma.job.findMany({ where: { createdById: userId, moderation: "REJECTED" }, select: { id: true, title: true, reviewNote: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  return {
    range,
    generatedAt: now.toISOString(),
    kpis: [
      { key: "uploads", label: "My uploads", value: sum(perModel.map((m) => m.total)), sub: "across 8 modules", deltaPct: null, spark: spark(uploads) },
      { key: "published", label: "Published", value: sum(perModel.map((m) => m.approved)), sub: "cleared review", deltaPct: null, spark: [] },
      { key: "pending", label: "Pending review", value: sum(perModel.map((m) => m.pending)), sub: "with reviewers", deltaPct: null, spark: [] },
      { key: "views", label: "Views on my jobs", value: sum(topJobs.map((j) => j.views)), sub: "lifetime, top jobs", deltaPct: null, spark: [] },
    ],
    trend: [series(timeline, { key: "mine", label: "My uploads", current: uploads, previous: new Array<number>(timeline.count).fill(0) })],
    topJobs,
    feedback: rejected.map((r) => ({ id: r.id, title: r.title, reason: r.reviewNote ?? "Needs changes", createdAt: r.createdAt.toISOString(), href: "/admin/jobs?tab=rejected" })),
  };
}

async function myModuleCounts(table: CreatedTable, userId: string, period: Period) {
  const [counts] = await prisma.$queryRawUnsafe<Array<{ total: number; approved: number; pending: number }>>(
    `SELECT count(*)::int AS total,
       count(*) FILTER (WHERE "moderation" = 'APPROVED')::int AS approved,
       count(*) FILTER (WHERE "moderation" = 'PENDING')::int AS pending
     FROM "${table}" WHERE "createdById" = $1`,
    userId
  );
  return { ...(counts ?? { total: 0, approved: 0, pending: 0 }), created: await createdPerDay(table, period, userId) };
}

function mergeDayCounts(maps: DayCounts[]): DayCounts {
  const merged: DayCounts = new Map();
  for (const map of maps) for (const [day, n] of map) merged.set(day, (merged.get(day) ?? 0) + n);
  return merged;
}

