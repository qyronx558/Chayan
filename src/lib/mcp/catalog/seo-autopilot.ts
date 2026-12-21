import { z } from "zod"
import * as estimate from "@/app/api/admin/seo/agent/estimate/route"
import * as outcomes from "@/app/api/admin/seo/agent/outcomes/route"
import * as overview from "@/app/api/admin/seo/agent/overview/route"
import * as revertProposal from "@/app/api/admin/seo/agent/proposals/[id]/revert/route"
import * as proposalById from "@/app/api/admin/seo/agent/proposals/[id]/route"
import * as proposalsBulk from "@/app/api/admin/seo/agent/proposals/bulk/route"
import * as proposals from "@/app/api/admin/seo/agent/proposals/route"
import * as run from "@/app/api/admin/seo/agent/run/route"
import * as runs from "@/app/api/admin/seo/agent/runs/route"
import * as settings from "@/app/api/admin/seo/agent/settings/route"
import * as tasksBulk from "@/app/api/admin/seo/agent/tasks/bulk/route"
import * as tasks from "@/app/api/admin/seo/agent/tasks/route"
import { agentSettingsPatchSchema } from "@/lib/seo-agent/settings"
import { AGENT_IDS, PROPOSAL_STATUSES, TASK_STATUSES } from "@/lib/seo-agent/types"
import { callRoute, CHANGE_RESULT, defineOperation, idInput, noInput, pageNumber, type Operation } from "../operation"
import { fields, type Shape } from "../projection"
import { batchIds, entityType, pageItems } from "./seo-inputs"

const PROPOSAL = fields(
  "id", "agent", "entityType", "entityId", "path", "title", "status", "risk", "fields", "seoBefore", "seoAfter", "aiBefore", "aiAfter",
  "autoApplied", "appliedAt", "outcomeLabel", "createdAt", "rejectReason", "gain", "fails", "warns"
)

const OVERVIEW: Shape = {
  ...fields("migrated", "nextRunAt", "kpis", "pipeline"),
  agents: fields("id", "mode", "eligibility", "queued", "pending", "applied30d", "proposed30d", "costInr30d", "outcomes"),
  activity: fields("id", "agent", "status", "path", "title", "autoApplied", "updatedAt"),
}

const SETTINGS: Shape = fields("success", "settings", "error")

const agent = z.enum(AGENT_IDS)

const proposalListInput = z.strictObject({
  status: z.enum(PROPOSAL_STATUSES).default("PENDING"),
  agent: agent.optional(),
  type: entityType.optional(),
  q: z.string().max(200).optional(),
  limit: z.number().int().min(10).max(50).default(20),
  offset: z.number().int().min(0).max(10_000).default(0),
})

const queueInput = z.strictObject({
  page: pageNumber,
  size: z.number().int().min(10).max(50).default(20),
  status: z.enum(["all", ...TASK_STATUSES]).default("QUEUED"),
  agent: agent.optional(),
})

const reads: Operation[] = [
  defineOperation({ name: "seo_autopilot.overview", kind: "read", description: "What the SEO autopilot is doing, what it changed and what it cost.", input: noInput, output: OVERVIEW, run: () => callRoute(overview.GET) }),
  defineOperation({
    name: "seo_autopilot.proposals",
    kind: "read",
    description: "Changes the autopilot suggests.",
    input: proposalListInput,
    output: { ...fields("total", "counts"), items: PROPOSAL },
    run: (query) => callRoute(proposals.GET, { query }),
  }),
  defineOperation({
    name: "seo_autopilot.proposal",
    kind: "read",
    description: "One suggested change: before, after and its checks.",
    input: idInput,
    output: { proposal: { ...PROPOSAL, ...fields("before", "after"), checks: fields("id", "label", "status") }, ...fields("page", "queries") },
    run: (params) => callRoute(proposalById.GET, { params }),
  }),
  defineOperation({
    name: "seo_autopilot.queue",
    kind: "read",
    description: "Pages waiting for the autopilot.",
    input: queueInput,
    output: { ...fields("total", "page", "size", "counts"), tasks: fields("id", "agent", "entityType", "entityId", "status", "priority", "pinned", "reasons", "attempts", "page") },
    run: (query) => callRoute(tasks.GET, { query }),
  }),
  defineOperation({
    name: "seo_autopilot.runs",
    kind: "read",
    description: "Autopilot run history.",
    input: noInput,
    output: { ...fields("configured", "runs"), github: fields("id", "status", "conclusion", "event", "createdAt", "updatedAt", "title") },
    run: () => callRoute(runs.GET),
  }),
  defineOperation({ name: "seo_autopilot.results", kind: "read", description: "Whether applied changes helped.", input: noInput, output: fields("byAgent", "byType", "timeline"), run: () => callRoute(outcomes.GET) }),
  defineOperation({ name: "seo_autopilot.cost_estimate", kind: "read", description: "What the next run would cost.", input: noInput, output: true, run: () => callRoute(estimate.GET) }),
  defineOperation({ name: "seo_autopilot.settings", kind: "read", description: "Autopilot settings.", input: noInput, output: SETTINGS, run: () => callRoute(settings.GET) }),
]

const changes: Operation[] = [
  defineOperation({
    name: "seo_autopilot.decide",
    kind: "write",
    description: "Approve (applies to the live pages now) or reject suggested changes.",
    input: z.strictObject({ ids: batchIds, decision: z.enum(["approve", "reject"]), reason: z.string().max(500).optional() }),
    output: fields("success", "done", "errors", "error"),
    run: (body) => callRoute(proposalsBulk.POST, { method: "POST", body }),
  }),
  defineOperation({ name: "seo_autopilot.undo", kind: "write", description: "Undo an applied change.", input: idInput, output: CHANGE_RESULT, run: (params) => callRoute(revertProposal.POST, { method: "POST", params }) }),
  defineOperation({
    name: "seo_autopilot.queue_pages",
    kind: "write",
    description: "Ask the autopilot to work on pages next.",
    input: z.strictObject({ items: pageItems, agents: z.array(agent).min(1) }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(tasks.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo_autopilot.manage_queue",
    kind: "write",
    description: "Pin, unpin, boost or remove queued work.",
    input: z.strictObject({ ids: batchIds, action: z.enum(["pin", "unpin", "boost", "remove"]) }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(tasksBulk.POST, { method: "POST", body }),
  }),
  defineOperation({
    name: "seo_autopilot.run",
    kind: "write",
    description: "Start an autopilot run in the background. Uses AI credit. dryRun=true changes nothing.",
    input: z.strictObject({ dryRun: z.boolean().default(false), maxTasks: z.number().int().min(1).max(500).optional() }),
    output: CHANGE_RESULT,
    run: (body) => callRoute(run.POST, { method: "POST", body: { action: "dispatch", ...body } }),
  }),
  defineOperation({
    name: "seo_autopilot.cancel_run",
    kind: "write",
    description: "Stop a running autopilot run.",
    input: z.strictObject({ runId: z.number().int().positive() }),
    output: CHANGE_RESULT,
    run: ({ runId }) => callRoute(run.POST, { method: "POST", body: { action: "cancel", runId } }),
  }),
  defineOperation({
    name: "seo_autopilot.update_settings",
    kind: "write",
    description: "Change autopilot settings, budget included. Turning it on lets it work unattended, so confirm first.",
    input: agentSettingsPatchSchema,
    output: SETTINGS,
    run: (body) => callRoute(settings.PATCH, { method: "PATCH", body }),
  }),
]

export const seoAutopilotOperations: Operation[] = [...reads, ...changes]
