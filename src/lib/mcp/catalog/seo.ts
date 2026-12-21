import { z } from "zod"
import * as aiSearch from "@/app/api/admin/seo/ai/route"
import * as bulk from "@/app/api/admin/seo/bulk/route"
import * as contentHealth from "@/app/api/admin/seo/content/route"
import * as searchConsole from "@/app/api/admin/seo/gsc/route"
import * as keywords from "@/app/api/admin/seo/keywords/route"
import * as link from "@/app/api/admin/seo/link/route"
import * as overview from "@/app/api/admin/seo/overview/route"
import * as pageById from "@/app/api/admin/seo/pages/[type]/[id]/route"
import * as suggest from "@/app/api/admin/seo/pages/[type]/[id]/suggest/route"
import * as pages from "@/app/api/admin/seo/pages/route"
import * as promote from "@/app/api/admin/seo/promote/route"
import * as redirects from "@/app/api/admin/seo/redirects/route"
import * as undoChange from "@/app/api/admin/seo/revert/route"
import * as run from "@/app/api/admin/seo/run/route"
import * as search from "@/app/api/admin/seo/search/route"
import * as settings from "@/app/api/admin/seo/settings/route"
import * as viral from "@/app/api/admin/seo/viral/route"
import * as visibility from "@/app/api/admin/seo/visibility/route"
import { overridePatchSchema } from "@/lib/seo/overrides"
import { seoSettingsPatchSchema } from "@/lib/seo/settings"
import { callRoute, CHANGE_RESULT, changesOf, defineOperation, idInput, noInput, pageNumber, recordId, type Operation } from "../operation"
import { fields, type Shape } from "../projection"
import { entityType, pageItems, pageRef } from "./seo-inputs"

/** A canonical address elsewhere would hand this site's search ranking to another one. */
const { canonical: _canonical, ...editableOverrides } = overridePatchSchema.shape
/** Reports go out by email, so who gets them is set in the panel. */
const { reportEmail: _reportEmail, reportEnabled: _reportEnabled, ...editableSettings } = seoSettingsPatchSchema.shape

const sitePath = z.string().max(500).regex(/^\/(?![/\\])[^\s\\]*$/, "Use a path on this site, such as /jobs")

const SITE_SETTINGS: Shape = {
  ...fields("success", "error"),
  settings: fields(
    "templates", "aiBots", "llmsAuto", "llmsIntro", "indexNowEnabled", "qualityGateEnabled", "qualityGateMinScore", "viralThreshold",
    "competitors", "visibilityEnabled", "visibilityPerRun", "privateJobLimit", "scheduleEnabled", "lastScanAt", "lastPingAt", "lastGscAt"
  ),
}

const AUDIT: Shape = fields("success", "error", "audit")

const PAGE_ROW: Shape = fields(
  "entityType", "entityId", "path", "title", "live", "noindex", "seoScore", "aiScore", "issueCount", "criticalCount", "issues", "views7d",
  "searchVisits7d", "aiVisits7d", "gscClicks", "gscImpressions", "gscPosition", "indexStatus", "contentAt", "overriddenAt"
)

const pageListInput = z.strictObject({
  page: pageNumber,
  pageSize: z.number().int().min(10).max(50).default(20),
  type: entityType.optional(),
  q: z.string().max(200).optional(),
  severity: z.literal("critical").optional(),
  sort: z.enum(["views", "seo", "ai", "issues", "impressions", "clicks", "position", "updated", "stale"]).default("views"),
})

const PAGE_REPORT: Shape = {
  ...fields("audit", "overrides", "metrics", "template", "queries"),
  doc: fields("entityType", "entityId", "path", "title", "bodyPreview", "words"),
  history: fields("id", "action", "at"),
}

const SEARCH_REPORT = fields("gscConfigured", "lastGscAt", "summary", "topQueries", "quickWins", "cannibalization", "vitals", "coverage", "notIndexed")

const reads: Operation[] = [
  defineOperation({ name: "seo.overview", kind: "read", description: "SEO health of the whole site.", input: noInput, output: fields("migrated", "overview", "status"), run: () => callRoute(overview.GET) }),
  defineOperation({ name: "seo.pages", kind: "read", description: "Pages with their SEO scores and issues.", input: pageListInput, output: { ...fields("total", "page", "pageSize"), rows: PAGE_ROW }, run: (query) => callRoute(pages.GET, { query }) }),
  defineOperation({
    name: "seo.page",
    kind: "read",
    description: "Full SEO audit of one page with its metrics and search queries.",
    input: z.strictObject(pageRef),
    output: PAGE_REPORT,
    run: (page) => callRoute(pageById.GET, { params: { type: page.entityType, id: page.entityId } }),
  }),
  defineOperation({ name: "seo.search", kind: "read", description: "Google Search results, quick wins and index coverage.", input: noInput, output: SEARCH_REPORT, run: () => callRoute(search.GET) }),
  defineOperation({
    name: "seo.ai_search",
    kind: "read",
    description: "Traffic and citations from AI search engines.",
    input: z.strictObject({ days: z.number().int().min(7).max(90).default(28) }),
    output: fields("days", "traffic", "shareOfVoice", "recent", "lowAi", "readiness", "crawlers", "engines"),
    run: (query) => callRoute(aiSearch.GET, { query }),
  }),
  defineOperation({
    name: "seo.viral",
    kind: "read",
    description: "Pages rising now, and searches the site has no page for.",
    input: z.strictObject({ hours: z.number().int().min(1).max(48).default(6) }),
    output: { ...fields("hours", "threshold", "radar", "trends"), gaps: { term: "typed-by-visitors", ...fields("total", "zero", "recent", "older") } },
    run: (query) => callRoute(viral.GET, { query }),
  }),
  defineOperation({ name: "seo.content_health", kind: "read", description: "Stale pages and missing internal links.", input: noInput, output: fields("expired", "stale", "chainGaps"), run: () => callRoute(contentHealth.GET) }),
  defineOperation({
    name: "seo.keywords",
    kind: "read",
    description: "Tracked keywords.",
    input: noInput,
    output: { keywords: fields("id", "keyword", "cluster", "targetPath", "position", "clicks", "impressions") },
    run: () => callRoute(keywords.GET),
  }),
  defineOperation({
    name: "seo.redirects",
    kind: "read",
    description: "Active redirects and addresses visitors could not find.",
    input: noInput,
    output: { active: fields("id", "fromPath", "toPath", "hits", "updatedAt"), missing: fields("id", "fromPath", "hits", "lastHitAt", "suggestion") },
    run: () => callRoute(redirects.GET),
  }),
  defineOperation({ name: "seo.settings", kind: "read", description: "SEO settings.", input: noInput, output: SITE_SETTINGS, run: () => callRoute(settings.GET) }),
]

const pageChanges: Operation[] = [
  defineOperation({
    name: "seo.suggest",
    kind: "write",
    description: "Ask the site's AI for a draft title, description and FAQ for a page. Uses AI credit; nothing is saved.",
    input: z.strictObject(pageRef),
    output: fields("success", "error", "suggestion"),
    run: (page) => callRoute(suggest.POST, { method: "POST", params: { type: page.entityType, id: page.entityId } }),
  }),
  defineOperation({
    name: "seo.update_page",
    kind: "write",
    description: "Change the SEO title, description, FAQ or index setting of a live page.",
    input: z.strictObject({ ...pageRef, changes: changesOf(editableOverrides) }),
    output: AUDIT,
    run: ({ changes, ...page }) => callRoute(pageById.PATCH, { method: "PATCH", params: { type: page.entityType, id: page.entityId }, body: changes }),
  }),
  defineOperation({
    name: "seo.bulk",
    kind: "write",
    description: "Refresh pages, hide them from or show them in search engines, or fill in missing SEO text with AI.",
    input: z.strictObject({ action: z.enum(["refresh", "noindex", "index", "ai-fill"]), items: pageItems }),
    output: fields("success", "done", "errors", "refreshed", "error"),
    run: (body) => callRoute(bulk.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo.undo_change",
    kind: "write",
    description: "Undo one SEO change, using its id from the history in seo.page.",
    input: z.strictObject({ logId: recordId }),
    output: AUDIT,
    run: (body) => callRoute(undoChange.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo.promote",
    kind: "write",
    description: "Put a page on the homepage slider for some days and tell search engines about it.",
    input: z.strictObject({ ...pageRef, feature: z.boolean().default(true), pin: z.boolean().default(false), days: z.number().int().min(1).max(30).default(3) }),
    output: fields("success", "featuredId", "error"),
    run: (body) => callRoute(promote.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo.link_to_job",
    kind: "write",
    description: "Link a result, admit card, answer key or syllabus to its job.",
    input: z.strictObject({ kind: z.enum(["RESULT", "ADMIT_CARD", "ANSWER_KEY", "SYLLABUS"]), id: recordId, jobId: recordId }),
    output: fields("success", "error"),
    run: (body) => callRoute(link.POST, { method: "POST", body }),
  }),
]

const siteChanges: Operation[] = [
  defineOperation({
    name: "seo.run",
    kind: "write",
    description: "Run SEO jobs now: scan pages, count traffic, tell search engines, or find trends.",
    input: z.strictObject({ tasks: z.array(z.enum(["scan", "full-scan", "traffic", "ping", "trends"])).min(1).max(4) }),
    output: fields("success", "results", "error"),
    run: (body) => callRoute(run.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo.sync_search_console",
    kind: "write",
    description: "Fetch Google Search Console numbers now.",
    input: noInput,
    output: fields("success", "result", "error"),
    run: () => callRoute(searchConsole.POST, { method: "POST" }),
  }),
  defineOperation({
    name: "seo.check_visibility",
    kind: "write",
    description: "Check whether AI search engines cite this site for up to three keywords. Uses paid credit.",
    input: z.strictObject({ keywords: z.array(z.string().min(2).max(200)).min(1).max(3) }),
    output: fields("success", "result", "error"),
    run: (body) => callRoute(visibility.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo.add_keywords",
    kind: "write",
    description: "Track more keywords.",
    input: z.strictObject({ keywords: z.array(z.string().min(2).max(200)).min(1).max(50), cluster: z.string().max(80).optional(), targetPath: sitePath.optional() }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(keywords.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo.set_redirect",
    kind: "write",
    description: "Send visitors of one address on this site to another page on this site.",
    input: z.strictObject({ fromPath: sitePath, toPath: sitePath }),
    output: { ...fields("success", "error"), redirect: fields("id", "fromPath", "toPath") },
    run: (body) => callRoute(redirects.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo.update_settings",
    kind: "write",
    description: "Change SEO settings. Templates and crawler rules affect every page, so confirm first.",
    input: changesOf(editableSettings),
    output: SITE_SETTINGS,
    run: (body) => callRoute(settings.PATCH, { method: "PATCH", body }),
  }),
]

const deletes: Operation[] = [
  defineOperation({
    name: "seo.reset_page",
    kind: "delete",
    description: "Remove every SEO change made to a page.",
    input: z.strictObject(pageRef),
    output: AUDIT,
    run: (page) => callRoute(pageById.DELETE, { method: "DELETE", params: { type: page.entityType, id: page.entityId } }),
  }),
  defineOperation({ name: "seo.delete_keyword", kind: "delete", description: "Stop tracking a keyword.", input: idInput, output: CHANGE_RESULT, run: (query) => callRoute(keywords.DELETE, { method: "DELETE", query }) }),
  defineOperation({ name: "seo.delete_redirect", kind: "delete", description: "Delete a redirect.", input: idInput, output: CHANGE_RESULT, run: (query) => callRoute(redirects.DELETE, { method: "DELETE", query }) }),
]

export const seoOperations: Operation[] = [...reads, ...pageChanges, ...siteChanges, ...deletes]
