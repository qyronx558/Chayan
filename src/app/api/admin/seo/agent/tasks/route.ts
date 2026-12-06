import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { queuePages } from "@/lib/seo-agent/queue"
import { AGENT_IDS, TASK_STATUSES } from "@/lib/seo-agent/types"

export const dynamic = "force-dynamic"

const SORTS = { priority: [{ pinned: "desc" }, { priority: "desc" }], newest: [{ createdAt: "desc" }], oldest: [{ createdAt: "asc" }], attempts: [{ attempts: "desc" }] } as const

/** The queue: server-side filters, sort and paging. Page titles come from SeoPage. */
export async function GET(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const sp = req.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get("page")) || 1)
  const size = Math.min(100, Math.max(10, Number(sp.get("size")) || 50))
  const status = sp.get("status") ?? "QUEUED"
  const agent = sp.get("agent")
  const type = sp.get("type")
  const q = sp.get("q")?.trim()
  const sort = (sp.get("sort") ?? "priority") as keyof typeof SORTS
  const where: Prisma.SeoAgentTaskWhereInput = {
    ...(status !== "all" && (TASK_STATUSES as readonly string[]).includes(status) ? { status } : {}),
    ...(agent && (AGENT_IDS as readonly string[]).includes(agent) ? { agent } : {}),
    ...(type && (SEO_ENTITY_TYPES as readonly string[]).includes(type) ? { entityType: type } : {}),
  }
  try {
    if (q) {
      const pages = await prisma.seoPage.findMany({ where: { OR: [{ title: { contains: q, mode: "insensitive" } }, { path: { contains: q, mode: "insensitive" } }] }, select: { entityId: true }, take: 500 })
      where.entityId = { in: pages.map((p) => p.entityId) }
    }
    const [total, tasks, counts] = await Promise.all([
      prisma.seoAgentTask.count({ where }),
      prisma.seoAgentTask.findMany({ where, orderBy: [...(SORTS[sort] ?? SORTS.priority)], skip: (page - 1) * size, take: size }),
      prisma.seoAgentTask.groupBy({ by: ["status"], _count: { _all: true } }),
    ])
    const pages = tasks.length
      ? await prisma.seoPage.findMany({
          where: { OR: tasks.map((t) => ({ entityType: t.entityType, entityId: t.entityId })) },
          select: { entityType: true, entityId: true, title: true, path: true, seoScore: true, aiScore: true, views7d: true, gscImpressions: true, gscPosition: true },
        })
      : []
    const by = new Map(pages.map((p) => [`${p.entityType}:${p.entityId}`, p]))
    return NextResponse.json({
      success: true,
      total,
      page,
      size,
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
      tasks: tasks.map((t) => ({ ...t, page: by.get(`${t.entityType}:${t.entityId}`) ?? null })),
    })
  } catch (e) {
    return seoError(e)
  }
}

const queueSchema = z.object({
  items: z.array(z.object({ entityType: z.enum(SEO_ENTITY_TYPES), entityId: z.string().min(1).max(60) })).min(1).max(500),
  agents: z.array(z.enum(AGENT_IDS)).min(1),
})

/** Queue pages by hand (pinned: they run first). */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = queueSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  try {
    const queued = await queuePages(parsed.data.items, parsed.data.agents, g.user.id)
    await seoAudit("SEO_AGENT_QUEUE", "SeoAgentTask", "manual", g.user.id, { pages: parsed.data.items.length, agents: parsed.data.agents, queued })
    return NextResponse.json({ success: true, queued })
  } catch (e) {
    return seoError(e)
  }
}
