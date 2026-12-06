import { prisma } from "@/lib/prisma"
import { AGENTS, type AgentDef } from "./registry"
import type { AgentSettingsView } from "./settings"
import type { AgentId, PriorityWeights } from "./types"

/**
 * Triage: plain SQL over SeoPage, no LLM. Picks the pages where a fix is worth the
 * most and queues one task per (page, agent). This is what lets the autopilot cover
 * millions of pages: each run only ever works the top of a ranked queue.
 *
 *   priority = (1 + expected gain) × fixability ÷ (1 + agent cost)
 *   gain     = impressions, views, "quick win" (position 4–20, weak CTR), AI visits, velocity
 *   fixable  = issues this agent can fix, weighted by severity
 */

/** Queue depth kept per agent: enough for many runs, small enough to stay cheap. */
export const QUEUE_CAP_PER_AGENT = 5000

/** SQL for the gain part; $1..$5 are the weights. */
const GAIN_SQL = `(
  $1::float8 * ln(1 + p."gscImpressions") +
  $2::float8 * ln(1 + p."views7d") +
  $3::float8 * (CASE WHEN p."gscPosition" BETWEEN 4 AND 20 AND COALESCE(p."gscCtr", 0) < 0.03 AND p."gscImpressions" >= 50 THEN 1 ELSE 0 END) +
  $4::float8 * ln(1 + p."aiVisits7d") +
  $5::float8 * LEAST(p."velocity", 10)
)`

const FIX_SQL = `(SELECT COALESCE(SUM(CASE e->>'severity' WHEN 'critical' THEN 3 WHEN 'warning' THEN 2 ELSE 1 END), 0)
  FROM jsonb_array_elements(COALESCE(p."issues", '[]'::jsonb)) e WHERE e->>'rule' = ANY($6::text[]))`

function candidateWhere(a: AgentDef): string {
  const base = [`p."live" = true`, `p."entityType" = ANY($7::text[])`]
  if (a.id === "links") base.push(`p."relatedLinks" IS NULL`, `(p."views7d" > 0 OR p."gscImpressions" > 0 OR p."overriddenAt" IS NOT NULL)`)
  else base.push(`EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p."issues", '[]'::jsonb)) e WHERE e->>'rule' = ANY($6::text[]))`)
  if (a.id !== "freshness") base.push(`p."noindex" = false`, `NOT (COALESCE(p."issues", '[]'::jsonb) @> '[{"rule":"thin_content"}]'::jsonb)`)
  // A human edited this page's SEO in the last week: leave it alone for now.
  if (a.id === "meta" || a.id === "answer") base.push(`NOT (p."overriddenAt" > now() - interval '7 days' AND p."updatedById" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "SeoAgentProposal" r WHERE r."entityType" = p."entityType" AND r."entityId" = p."entityId" AND r."appliedAt" >= p."overriddenAt" - interval '1 minute'))`)
  // Cooldowns: after an apply (let Search Console measure it) and after a rejection.
  base.push(`NOT EXISTS (
    SELECT 1 FROM "SeoAgentProposal" q
    WHERE q."entityType" = p."entityType" AND q."entityId" = p."entityId" AND q."agent" = $8::text
      AND ((q."status" IN ('APPLIED', 'REVERTED') AND q."appliedAt" > now() - make_interval(days => $9::int))
        OR (q."status" IN ('REJECTED', 'BLOCKED') AND q."createdAt" > now() - make_interval(days => $10::int))
        OR (q."status" = 'FAILED' AND q."createdAt" > now() - interval '1 day')))`)
  return base.join("\n    AND ")
}

export interface TriageResult {
  queued: Record<string, number>
  released: number
}

function weightParams(w: PriorityWeights) {
  return [w.impressions, w.views, w.quickWin, w.ai, w.velocity]
}

export async function runTriage(settings: AgentSettingsView, opts: { agents?: AgentId[] } = {}): Promise<TriageResult> {
  // Tasks left RUNNING by a crashed run go back to the queue.
  const released = await prisma.seoAgentTask.updateMany({ where: { status: "RUNNING", updatedAt: { lt: new Date(Date.now() - 2 * 3600_000) } }, data: { status: "QUEUED" } })
  const queued: Record<string, number> = {}
  for (const a of AGENTS) {
    if (settings.modes[a.id] === "off" || (opts.agents && !opts.agents.includes(a.id))) continue
    const types = a.types.filter((t) => settings.entityTypes.includes(t))
    if (!types.length) continue
    const open = await prisma.seoAgentTask.count({ where: { agent: a.id, status: "QUEUED" } })
    const room = Math.min(QUEUE_CAP_PER_AGENT - open, settings.maxTasksPerRun * 5)
    if (room <= 0) continue
    const fixSql = a.id === "links" ? "1" : FIX_SQL
    const n = await prisma.$executeRawUnsafe(
      `INSERT INTO "SeoAgentTask" ("id", "entityType", "entityId", "agent", "priority", "status", "openKey", "reasons", "source", "createdAt", "updatedAt")
       SELECT gen_random_uuid()::text, c."entityType", c."entityId", $8::text, c.priority, 'QUEUED', c."entityType" || ':' || c."entityId" || ':' || $8::text, c.reasons, 'triage', now(), now()
       FROM (
         SELECT p."entityType", p."entityId",
           round(((1 + ${GAIN_SQL}) * ${fixSql} / (1 + $11::float8))::numeric, 3)::float8 AS priority,
           ARRAY(SELECT DISTINCT e->>'rule' FROM jsonb_array_elements(COALESCE(p."issues", '[]'::jsonb)) e WHERE e->>'rule' = ANY($6::text[])) AS reasons
         FROM "SeoPage" p
         WHERE ${candidateWhere(a)}
       ) c
       WHERE c.priority >= $12::float8
       ORDER BY c.priority DESC
       LIMIT $13::int
       ON CONFLICT ("openKey") DO NOTHING`,
      ...weightParams(settings.weights),
      a.fixes,
      types,
      a.id,
      settings.cooldownDays,
      settings.rejectCooldownDays,
      a.cost,
      settings.minPriority,
      room
    )
    queued[a.id] = n
  }
  return { queued, released: released.count }
}

/**
 * The pages triage WOULD pick with these weights (no writes): powers the live
 * preview next to the priority sliders.
 */
export async function previewPriority(settings: AgentSettingsView, weights: PriorityWeights, limit = 10) {
  const meta = AGENTS.find((a) => a.id === "meta")!
  const fixes = [...new Set(AGENTS.flatMap((a) => (settings.modes[a.id] === "off" ? [] : a.fixes)))]
  return prisma.$queryRawUnsafe<{ entityType: string; entityId: string; title: string; path: string; priority: number; gscImpressions: number; views7d: number; gscPosition: number | null; seoScore: number; aiScore: number }[]>(
    `SELECT p."entityType", p."entityId", p."title", p."path", p."gscImpressions", p."views7d", p."gscPosition", p."seoScore", p."aiScore",
       round(((1 + ${GAIN_SQL}) * ${FIX_SQL})::numeric, 2)::float8 AS priority
     FROM "SeoPage" p
     WHERE p."live" = true AND p."noindex" = false AND p."entityType" = ANY($7::text[])
       AND EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p."issues", '[]'::jsonb)) e WHERE e->>'rule' = ANY($6::text[]))
     ORDER BY priority DESC
     LIMIT $8::int`,
    ...weightParams(weights),
    fixes.length ? fixes : meta.fixes,
    settings.entityTypes,
    limit
  )
}
