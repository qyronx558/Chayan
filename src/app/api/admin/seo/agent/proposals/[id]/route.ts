import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { badRequest, readJson, seoError, seoGuard } from "@/lib/seo/api"
import { isSeoEntityType } from "@/lib/seo/types"
import { applyProposal, loadPageState, rejectProposal } from "@/lib/seo-agent/apply"
import { AGENT_BY_ID, BODY_FIELDS, SEO_LAYER_FIELDS } from "@/lib/seo-agent/registry"
import type { AgentId, ChangeSet, CheckResult } from "@/lib/seo-agent/types"
import { riskOf, verifyDraft } from "@/lib/seo-agent/verify/index"
import { getAgentSettings } from "@/lib/seo-agent/settings"
import { logAndReturn } from "@/lib/log-fallback"

export const dynamic = "force-dynamic"
export const maxDuration = 60

type Ctx = { params: Promise<{ id: string }> }

/** One proposal with the page context a reviewer needs. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { id } = await params
  try {
    const p = await prisma.seoAgentProposal.findUnique({ where: { id }, include: { task: { select: { reasons: true, priority: true, source: true, attempts: true } } } })
    if (!p) return NextResponse.json({ success: false, error: "Proposal not found" }, { status: 404 })
    const [page, queries, others] = await Promise.all([
      prisma.seoPage.findUnique({
        where: { entityType_entityId: { entityType: p.entityType, entityId: p.entityId } },
        select: { seoScore: true, aiScore: true, views7d: true, searchVisits7d: true, aiVisits7d: true, gscClicks: true, gscImpressions: true, gscCtr: true, gscPosition: true, issues: true },
      }),
      prisma.seoQuery.findMany({ where: { page: p.path }, orderBy: { impressions: "desc" }, take: 6, select: { query: true, clicks: true, impressions: true, position: true } }),
      prisma.seoAgentProposal.findMany({ where: { entityType: p.entityType, entityId: p.entityId, id: { not: p.id } }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, agent: true, status: true, createdAt: true } }),
    ])
    return NextResponse.json({ success: true, proposal: p, page, queries, others })
  } catch (e) {
    return seoError(e)
  }
}

const faq = z.array(z.object({ q: z.string().trim().min(3).max(240), a: z.string().trim().min(2).max(800) })).max(12).nullable()
const editSchema = z.object({
  after: z.object({
    seo: z
      .object({
        metaTitle: z.string().trim().max(120).nullable(),
        metaDescription: z.string().trim().max(320).nullable(),
        focusKeyword: z.string().trim().max(120).nullable(),
        tldr: z.string().trim().max(1000).nullable(),
        faq,
        noindex: z.boolean(),
        relatedLinks: z.array(z.object({ path: z.string().trim().max(300), title: z.string().trim().max(240) })).max(12).nullable(),
      })
      .partial()
      .optional(),
    content: z.record(z.string(), z.string().max(60_000)).optional(),
  }),
})

/** Edit a draft. Every deterministic check runs again on the edited version; the human edit replaces the AI reviewer. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { id } = await params
  const parsed = editSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid edit")
  try {
    const p = await prisma.seoAgentProposal.findUnique({ where: { id } })
    if (!p) return NextResponse.json({ success: false, error: "Proposal not found" }, { status: 404 })
    if (p.status !== "PENDING" && p.status !== "BLOCKED") return badRequest(`This proposal is ${p.status.toLowerCase()}`)
    if (!isSeoEntityType(p.entityType)) return badRequest("Unknown content type")
    const agent = p.agent as AgentId
    // An edit may only touch the fields this agent is allowed to write.
    const seoKeys = Object.keys(parsed.data.after.seo ?? {})
    const contentKeys = Object.keys(parsed.data.after.content ?? {})
    if (seoKeys.some((k) => !SEO_LAYER_FIELDS[agent].includes(k)) || contentKeys.some((k) => agent !== "body" || !(BODY_FIELDS[p.entityType as keyof typeof BODY_FIELDS] as string[]).includes(k))) {
      return badRequest(`${AGENT_BY_ID[agent].label} cannot change those fields`)
    }
    const state = await loadPageState(p.entityType, p.entityId, agent)
    if (!state) return badRequest("The page no longer exists")
    const settings = await getAgentSettings()
    const change = parsed.data.after as ChangeSet
    const v = verifyDraft({ agent, doc: state.doc, change, beforeContent: state.content, bannedExtra: settings.bannedPhrases, maxKeywordDensity: settings.maxKeywordDensity })
    const checks: CheckResult[] = [...v.checks, { id: "human", label: "Edited by a super admin", status: "pass", detail: `${g.user.name ?? g.user.email ?? "A super admin"} reviewed and edited this draft.` }]
    const updated = await prisma.seoAgentProposal.update({
      where: { id },
      data: {
        after: change as unknown as Prisma.InputJsonValue,
        fields: [...seoKeys, ...contentKeys],
        checks: checks as unknown as Prisma.InputJsonValue,
        status: v.passed ? "PENDING" : "BLOCKED",
        risk: riskOf(agent, checks),
        seoBefore: v.seoBefore,
        seoAfter: v.seoAfter,
        aiBefore: v.aiBefore,
        aiAfter: v.aiAfter,
        // The editor saw the page as it is now.
        sourceHash: state.hash,
      },
    })
    await prisma.seoAgentTask.update({ where: { id: p.taskId }, data: v.passed ? { status: "PROPOSED", openKey: `${p.entityType}:${p.entityId}:${p.agent}` } : { status: "BLOCKED" } }).catch(logAndReturn("api/admin/seo/agent/proposals/[id]", null))
    return NextResponse.json({ success: true, proposal: updated, passed: v.passed })
  } catch (e) {
    return seoError(e, "Could not save the edit")
  }
}

const decisionSchema = z.object({ decision: z.enum(["approve", "reject"]), reason: z.string().trim().max(500).optional() })

/** Approve (applies now) or reject. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { id } = await params
  const parsed = decisionSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid decision")
  try {
    if (parsed.data.decision === "reject") {
      await rejectProposal(id, g.user.id, parsed.data.reason)
      return NextResponse.json({ success: true, status: "REJECTED" })
    }
    const r = await applyProposal(id, { actorId: g.user.id })
    if (!r.ok) return NextResponse.json({ success: false, error: r.error, status: r.status }, { status: r.status === "INVALID" ? 400 : 409 })
    return NextResponse.json({ success: true, status: "APPLIED" })
  } catch (e) {
    return seoError(e, "Could not apply the change")
  }
}
