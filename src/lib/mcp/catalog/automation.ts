import { z } from "zod"
import * as botActivity from "@/app/api/admin/content-bot/activity/route"
import * as botPreview from "@/app/api/admin/content-bot/preview/route"
import * as botCancel from "@/app/api/admin/content-bot/run/cancel/route"
import * as botRun from "@/app/api/admin/content-bot/run/route"
import * as botSettings from "@/app/api/admin/content-bot/settings/route"
import * as botSources from "@/app/api/admin/content-bot/sources/route"
import * as feedById from "@/app/api/admin/private-feeds/[id]/route"
import * as feedsBulk from "@/app/api/admin/private-feeds/bulk/route"
import * as feedCatalog from "@/app/api/admin/private-feeds/catalog/route"
import * as feedDiscover from "@/app/api/admin/private-feeds/discover/route"
import * as feedLogos from "@/app/api/admin/private-feeds/logos/route"
import * as feeds from "@/app/api/admin/private-feeds/route"
import * as feedsCancel from "@/app/api/admin/private-feeds/runs/cancel/route"
import * as feedRuns from "@/app/api/admin/private-feeds/runs/route"
import * as feedSettings from "@/app/api/admin/private-feeds/settings/route"
import * as cleanup from "@/app/api/admin/retention/route"
import { botSettingsPatchSchema, customSourceSchema, runRequestSchema } from "@/lib/ingest/control"
import { feedSettingsPatchSchema } from "@/lib/private-jobs/settings"
import { retentionPatchSchema } from "@/lib/retention"
import { callRoute, CHANGE_RESULT, defineOperation, found, idInput, noInput, pageNumber, recordId, type Operation } from "../operation"
import { fields, type Shape } from "../projection"

const RUNS: Shape = {
  ...fields("configured", "error"),
  runs: fields("id", "status", "conclusion", "event", "createdAt", "updatedAt", "title"),
}
const SETTINGS: Shape = fields("success", "settings", "environment")

const sourceId = z.string().regex(/^[\w:./-]{1,120}$/, "This is not a valid source id")
const CATALOG_MATCHES = 50

const runId = z.strictObject({ id: z.number().int().positive() })

/** Without `allowHosts`: letting the bot read sites that are not official stays a decision made in the panel. */
const officialSource = z.strictObject(customSourceSchema.in.shape).omit({ allowHosts: true })

const botReads: Operation[] = [
  defineOperation({
    name: "content_bot.activity",
    kind: "read",
    description: "What the content bot posted, skipped or failed on, with a 24-hour summary.",
    input: z.strictObject({ page: pageNumber, status: z.enum(["POSTED", "SKIPPED", "DUPLICATE", "FAILED"]).optional(), source: sourceId.optional() }),
    output: {
      ...fields("last24h", "total", "page", "pageSize"),
      runs: fields("id", "source", "startedAt", "finishedAt", "imported", "errors", "detail"),
      items: fields("id", "sourceId", "url", "kind", "status", "reason", "entityType", "entityId", "quality", "confidence", "autoApproved", "attempts", "updatedAt"),
    },
    run: (query) => callRoute(botActivity.GET, { query }),
  }),
  defineOperation({ name: "content_bot.runs", kind: "read", description: "Latest runs of the content bot.", input: noInput, output: RUNS, run: () => callRoute(botRun.GET) }),
  defineOperation({ name: "content_bot.settings", kind: "read", description: "Content bot settings.", input: noInput, output: SETTINGS, run: () => callRoute(botSettings.GET) }),
  defineOperation({
    name: "content_bot.sources",
    kind: "read",
    description: "Official sites the bot reads, with 30-day results.",
    input: z.strictObject({
      page: pageNumber,
      q: z.string().max(100).optional(),
      level: z.enum(["CENTRAL", "STATE", "DISTRICT"]).optional(),
      state: z.string().max(100).optional(),
      status: z.enum(["all", "enabled", "disabled", "custom"]).default("all"),
    }),
    output: { ...fields("total", "page", "pageSize", "totals"), items: fields("id", "name", "level", "state", "district", "department", "url", "enabled", "custom", "stats") },
    run: (query) => callRoute(botSources.GET, { query }),
  }),
  defineOperation({
    name: "content_bot.preview_source",
    kind: "read",
    description: "Check which notices the bot would pick up from a source now. Nothing is saved.",
    input: z.strictObject({ id: sourceId }),
    output: fields("found", "relevant", "empty", "items"),
    run: (body) => callRoute(botPreview.POST, { method: "POST", body }),
  }),
]

const botChanges: Operation[] = [
  defineOperation({
    name: "content_bot.run",
    kind: "write",
    description: "Start the content bot now on GitHub, for one tier or one source. frequent = central and state boards; expire = close jobs whose last date has passed. dryRun=true saves nothing.",
    input: runRequestSchema,
    output: CHANGE_RESULT,
    run: (body) => callRoute(botRun.POST, { method: "POST", body }),
  }),
  defineOperation({ name: "content_bot.cancel_run", kind: "write", description: "Stop a running content bot run.", input: runId, output: CHANGE_RESULT, run: (body) => callRoute(botCancel.POST, { method: "POST", body }) }),
  defineOperation({
    name: "content_bot.update_settings",
    kind: "write",
    description: "Change content bot settings. Automatic approval lets the bot publish without review, so confirm first.",
    input: botSettingsPatchSchema,
    output: SETTINGS,
    run: (body) => callRoute(botSettings.PATCH, { method: "PATCH", body }),
  }),
  defineOperation({
    name: "content_bot.switch_sources",
    kind: "write",
    description: "Switch bot sources on or off.",
    input: z.strictObject({ ids: z.array(sourceId).min(1).max(200), enabled: z.boolean() }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(botSources.PATCH, { method: "PATCH", body }),
  }),
  defineOperation({
    name: "content_bot.add_source",
    kind: "write",
    description: "Add an official site for the bot to read.",
    input: officialSource,
    output: CHANGE_RESULT,
    run: (body) => callRoute(botSources.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "content_bot.delete_source",
    kind: "delete",
    description: "Remove a custom source. Built-in sources can only be switched off.",
    input: z.strictObject({ id: sourceId }),
    output: CHANGE_RESULT,
    run: (query) => callRoute(botSources.DELETE, { method: "DELETE", query }),
  }),
]

const FEED: Shape = {
  ...fields("id", "provider", "boardUrl", "enabled", "indiaOnly", "lastStatus", "lastError", "lastRunAt", "createdAt", "jobs"),
  company: fields("id", "name", "slug", "verifiedStatus"),
}

async function searchCatalog(search: string): Promise<Response> {
  const response = await callRoute(feedCatalog.GET)
  if (!response.ok) return response
  const { data } = (await response.json()) as { data: { company: string; sector: string }[] }
  const wanted = search.toLowerCase()
  return found(data.filter(({ company, sector }) => `${company} ${sector}`.toLowerCase().includes(wanted)).slice(0, CATALOG_MATCHES))
}

const feedReads: Operation[] = [
  defineOperation({ name: "job_feeds.list", kind: "read", description: "Every private-job feed with its last run and job counts.", input: noInput, output: { summary: true, data: FEED }, run: () => callRoute(feeds.GET) }),
  defineOperation({ name: "job_feeds.runs", kind: "read", description: "Latest feed runs.", input: noInput, output: RUNS, run: () => callRoute(feedRuns.GET) }),
  defineOperation({ name: "job_feeds.settings", kind: "read", description: "Job feed settings.", input: noInput, output: SETTINGS, run: () => callRoute(feedSettings.GET) }),
  defineOperation({
    name: "job_feeds.catalog",
    kind: "read",
    description: "Find companies whose job boards can be added in one step.",
    input: z.strictObject({ search: z.string().trim().min(2).max(100).describe("Part of a company name or sector") }),
    output: { data: fields("id", "company", "sector", "provider", "jobs", "added") },
    run: ({ search }) => searchCatalog(search),
  }),
  defineOperation({
    name: "job_feeds.discovery",
    kind: "read",
    description: "Companies whose job boards are being looked for.",
    input: noInput,
    output: { counts: true, data: fields("id", "name", "status", "provider", "jobs", "note", "checkedAt") },
    run: () => callRoute(feedDiscover.GET),
  }),
]

const newFeed = z.strictObject({
  provider: z.enum(["GREENHOUSE", "LEVER", "ASHBY", "SMARTRECRUITERS", "WORKABLE", "RECRUITEE", "PERSONIO", "BREEZY", "CAREER_PAGE"]),
  board: z.string().min(1).max(500).describe("Board token or URL"),
  companyName: z.string().min(1).max(150),
  companyWebsite: z.string().max(300).optional(),
  indiaOnly: z.boolean().default(true),
})

const feedChanges: Operation[] = [
  defineOperation({ name: "job_feeds.add", kind: "write", description: "Add a company's job board or careers page as a feed.", input: newFeed, output: CHANGE_RESULT, run: (body) => callRoute(feeds.POST, { method: "POST", body }) }),
  defineOperation({
    name: "job_feeds.add_from_catalog",
    kind: "write",
    description: "Add companies from the catalog.",
    input: z.strictObject({ ids: z.array(z.string().min(1).max(120)).min(1).max(100), scope: z.enum(["worldwide", "india"]).default("india") }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(feedCatalog.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "job_feeds.discover",
    kind: "write",
    description: "Queue company names, one per line, to look for their job boards.",
    input: z.strictObject({ names: z.string().min(1).max(10_000), indiaOnly: z.boolean().default(true) }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(feedDiscover.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "job_feeds.switch",
    kind: "write",
    description: "Switch feeds on or off, or limit them to India.",
    input: z.strictObject({ ids: z.array(recordId).min(1).max(200), action: z.enum(["enable", "disable", "indiaOnly", "everywhere"]) }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(feedsBulk.POST, { method: "POST", body }),
  }),
  defineOperation({ name: "job_feeds.sync", kind: "write", description: "Run one feed now.", input: idInput, output: fields("success", "data", "error"), run: (params) => callRoute(feedById.POST, { method: "POST", params }) }),
  defineOperation({
    name: "job_feeds.run",
    kind: "write",
    description: "Start a feed run now.",
    input: z.strictObject({ allSources: z.boolean().default(false) }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(feedRuns.POST, { method: "POST", body }),
  }),
  defineOperation({ name: "job_feeds.cancel_run", kind: "write", description: "Stop a running feed run.", input: runId, output: CHANGE_RESULT, run: (body) => callRoute(feedsCancel.POST, { method: "POST", body }) }),
  defineOperation({
    name: "job_feeds.find_logos",
    kind: "write",
    description: "Look for missing company logos.",
    input: noInput,
    output: fields("success", "checked", "found"),
    run: () => callRoute(feedLogos.POST, { method: "POST", body: {} }),
  }),
  defineOperation({
    name: "job_feeds.update_settings",
    kind: "write",
    description: "Change job feed settings. autoPublishAi=true publishes without review, so confirm first.",
    input: feedSettingsPatchSchema,
    output: SETTINGS,
    run: (body) => callRoute(feedSettings.PATCH, { method: "PATCH", body }),
  }),
  defineOperation({
    name: "job_feeds.delete",
    kind: "delete",
    description: "Remove a feed. closeJobs=true also closes its live jobs.",
    input: z.strictObject({ id: recordId, closeJobs: z.boolean().default(false) }),
    output: CHANGE_RESULT,
    run: ({ id, closeJobs }) => callRoute(feedById.DELETE, { method: "DELETE", params: { id }, query: { closeJobs: closeJobs ? 1 : 0 } }),
  }),
]

/** The settings decide when posts are deleted for good, so changing them counts as deleting. */
const cleanupOperations: Operation[] = [
  defineOperation({
    name: "cleanup.preview",
    kind: "read",
    description: "Cleanup settings and which expired posts the next cleanup would delete.",
    input: noInput,
    output: fields("settings", "totals", "preview"),
    run: () => callRoute(cleanup.GET),
  }),
  defineOperation({
    name: "cleanup.update_settings",
    kind: "delete",
    description: "Change after how many days expired posts are deleted automatically.",
    input: retentionPatchSchema,
    output: fields("success", "settings"),
    run: (body) => callRoute(cleanup.PATCH, { method: "PATCH", body }),
  }),
  defineOperation({
    name: "cleanup.run",
    kind: "delete",
    description: "Delete all expired posts that are past their grace period now. Run cleanup.preview first and show the person the numbers.",
    input: noInput,
    output: fields("success", "result"),
    run: () => callRoute(cleanup.POST, { method: "POST" }),
  }),
]

export const automationOperations: Operation[] = [...botReads, ...botChanges, ...feedReads, ...feedChanges, ...cleanupOperations]
