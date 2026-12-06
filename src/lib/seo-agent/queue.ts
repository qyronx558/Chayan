import { prisma } from "@/lib/prisma"
import type { SeoEntityType } from "@/lib/seo/types"
import { AGENT_BY_ID } from "./registry"
import type { AgentId, PageRef } from "./types"

/** Queue operations: manual queueing, claiming (shard-safe), and closing. */

export interface ClaimedTask {
  id: string
  entityType: SeoEntityType
  entityId: string
  agent: AgentId
}

/** Parses "--shard 2/4" style input (1-based) into { index, count }. */
export function parseShard(v: string | undefined | null): { index: number; count: number } | null {
  const m = v?.match(/^(\d+)\/(\d+)$/)
  if (!m) return null
  const index = Number(m[1])
  const count = Number(m[2])
  if (count < 1 || index < 1 || index > count) return null
  return { index: index - 1, count }
}

/**
 * Claims the top queued tasks (pinned first, then priority) for this run. FOR UPDATE
 * SKIP LOCKED keeps parallel shards from taking the same task.
 */
export async function claimTasks(runId: string, opts: { agents: AgentId[]; types: SeoEntityType[]; limit: number; shard?: { index: number; count: number } | null }): Promise<ClaimedTask[]> {
  if (!opts.agents.length || opts.limit <= 0) return []
  const shardSql = opts.shard && opts.shard.count > 1 ? `AND mod(abs(hashtext("entityId")), ${Math.floor(opts.shard.count)}) = ${Math.floor(opts.shard.index)}` : ""
  return prisma.$queryRawUnsafe<ClaimedTask[]>(
    `UPDATE "SeoAgentTask" SET "status" = 'RUNNING', "runId" = $1, "attempts" = "attempts" + 1, "updatedAt" = now()
     WHERE "id" IN (
       SELECT "id" FROM "SeoAgentTask"
       WHERE "status" = 'QUEUED' AND "agent" = ANY($2::text[]) AND "entityType" = ANY($3::text[]) ${shardSql}
       ORDER BY "pinned" DESC, "priority" DESC, "createdAt" ASC
       LIMIT $4::int
       FOR UPDATE SKIP LOCKED
     )
     RETURNING "id", "entityType", "entityId", "agent"`,
    runId,
    opts.agents,
    opts.types,
    opts.limit
  )
}

/** Queue pages by hand (Inventory, page editor, command palette). Pinned, so they run next. */
export async function queuePages(items: PageRef[], agents: AgentId[], userId: string | null): Promise<number> {
  const rows = items.flatMap((it) =>
    agents
      .filter((a) => AGENT_BY_ID[a].types.includes(it.entityType))
      .map((a) => ({
        entityType: it.entityType,
        entityId: it.entityId,
        agent: a,
        priority: 1000,
        pinned: true,
        source: "manual",
        status: "QUEUED",
        openKey: `${it.entityType}:${it.entityId}:${a}`,
        createdById: userId,
      }))
  )
  if (!rows.length) return 0
  const r = await prisma.seoAgentTask.createMany({ data: rows, skipDuplicates: true })
  // Pages that already had an open task get pinned instead.
  await prisma.seoAgentTask.updateMany({ where: { openKey: { in: rows.map((r) => r.openKey) }, status: "QUEUED" }, data: { pinned: true } })
  return r.count
}

export async function bulkTasks(action: "pin" | "unpin" | "remove" | "boost", ids: string[]) {
  const where = { id: { in: ids }, status: "QUEUED" }
  if (action === "remove") return (await prisma.seoAgentTask.updateMany({ where, data: { status: "SKIPPED", openKey: null, error: "Removed by a super admin" } })).count
  if (action === "boost") return (await prisma.seoAgentTask.updateMany({ where, data: { priority: { multiply: 2 } } })).count
  return (await prisma.seoAgentTask.updateMany({ where, data: { pinned: action === "pin" } })).count
}
