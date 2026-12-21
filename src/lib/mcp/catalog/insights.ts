import { z } from "zod"
import * as analytics from "@/app/api/admin/analytics/route"
import * as dashboard from "@/app/api/admin/dashboard/route"
import * as queue from "@/app/api/admin/queue/route"
import { REVIEWABLE_ENTITIES } from "@/lib/moderation"
import { callRoute, defineOperation, pageLimit, pageNumber, type Operation } from "../operation"
import { fields, type Shape } from "../projection"

const KPIS = fields("key", "label", "value", "sub", "deltaPct", "display")

/** Totals only: the route's list of recent uploads names the people behind them. */
const DASHBOARD: Shape = {
  data: {
    ...fields("range", "generatedAt", "pipeline", "trend"),
    kpis: KPIS,
    attention: fields("key", "label", "sub", "count"),
  },
}

const SEARCHES: Shape = { term: "typed-by-visitors", count: true, results: true }

const ANALYTICS: Shape = {
  data: {
    ...fields("range", "generatedAt"),
    overview: {
      kpis: KPIS,
      insights: fields("title", "explanation", "severity"),
      statusDonut: true,
      categories: fields("name", "jobs", "views"),
      popular: fields("id", "title", "slug", "department", "views", "bookmarks", "comments"),
    },
    audience: { kpis: KPIS, ...fields("quality", "devices", "funnel", "states", "avgTimeOnPageSec") },
    content: { modules: fields("module", "label", "items", "views", "viewsPerItem"), demand: true, topSearches: SEARCHES, zeroSearches: SEARCHES },
    acquisition: fields("sources", "landing"),
    monitoring: { kpis: KPIS, health: fields("key", "title", "status", "detail", "checkedAt"), ...fields("openIssues", "perf") },
  },
}

export const dashboardOperation = defineOperation({
  name: "dashboard.summary",
  kind: "read",
  description: "Content totals, what needs attention and the publishing pipeline.",
  input: z.strictObject({ range: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(7).describe("Days") }),
  output: DASHBOARD,
  run: (query) => callRoute(dashboard.GET, { query }),
})

export const reviewQueueOperation = defineOperation({
  name: "review_queue.list",
  kind: "read",
  description: "Posts from the content team and the bot that wait for review, with the official source of bot posts. Decide on them with <area>.review.",
  input: z.strictObject({
    page: pageNumber,
    limit: pageLimit,
    module: z.enum(REVIEWABLE_ENTITIES).optional(),
    moderation: z.enum(["PENDING", "APPROVED", "REJECTED"]).default("PENDING"),
    search: z.string().max(200).optional(),
  }),
  output: { data: fields("id", "title", "slug", "module", "moderation", "reviewNote", "createdAt", "ingest"), ...fields("pagination", "counts", "modules") },
  run: (query) => callRoute(queue.GET, { query }),
})

export const insightOperations: Operation[] = [
  dashboardOperation,
  reviewQueueOperation,
  defineOperation({
    name: "analytics.report",
    kind: "read",
    description: "Site traffic, popular content, searches, sources and health, as totals.",
    input: z.strictObject({ range: z.enum(["7D", "30D", "90D", "1Y"]).default("7D") }),
    output: ANALYTICS,
    run: (query) => callRoute(analytics.GET, { query }),
  }),
]
