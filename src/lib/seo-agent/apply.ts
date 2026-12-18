import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { revalidatePublicContent } from "@/lib/cache"
import { writeAuditEvent } from "@/lib/audit"
import { sanitizeRichHtml } from "@/lib/sanitize-rich"
import { loadOne, MODEL } from "@/lib/seo/entities"
import { overridePatchSchema, savePageOverride } from "@/lib/seo/overrides"
import { getSeoSettings } from "@/lib/seo/settings"
import { SEO_CONTENT_KIND, isSeoEntityType, type SeoDoc, type SeoEntityType } from "@/lib/seo/types"
import { loadBodyContent } from "./agents/body"
import type { ProposalBefore } from "./agents/common"
import { sourceFingerprint } from "./hash"
import { AGENT_BY_ID, HTML_FIELDS } from "./registry"
import { noteChanged } from "./revalidate"
import type { AgentId, ChangeSet } from "./types"
import { UserFacingError } from "@/lib/user-facing-error"
import { logAndReturn } from "@/lib/log-fallback"

/**
 * Applying and reverting proposals. Deterministic code only: the model never
 * writes to the database. Every apply is stale-checked, audited (hash-chained
 * AuditEvent), revalidated and pinged to IndexNow (through savePageOverride).
 */

export interface PageState {
  doc: SeoDoc
  overrides: { metaTitle: string | null; metaDescription: string | null; focusKeyword: string | null; tldr: string | null; faq: unknown; noindex: boolean; relatedLinks: unknown }
  content?: Record<string, string | null>
  hash: string
  metrics: Record<string, number | null>
}

export async function loadPageState(type: SeoEntityType, id: string, agent: AgentId): Promise<PageState | null> {
  const [settings, row] = await Promise.all([getSeoSettings(), prisma.seoPage.findUnique({ where: { entityType_entityId: { entityType: type, entityId: id } } })])
  const overrides = {
    metaTitle: row?.metaTitle ?? null,
    metaDescription: row?.metaDescription ?? null,
    focusKeyword: row?.focusKeyword ?? null,
    tldr: row?.tldr ?? null,
    faq: row?.faq ?? null,
    noindex: row?.noindex ?? false,
    relatedLinks: row?.relatedLinks ?? null,
  }
  const doc = await loadOne(type, id, settings.templates, overrides)
  if (!doc) return null
  const content = agent === "body" ? (await loadBodyContent([{ entityType: type, entityId: id }])).get(id) : undefined
  return {
    doc,
    overrides,
    content,
    hash: sourceFingerprint(agent, doc, overrides, content),
    metrics: metricsOf(row),
  }
}

export function metricsOf(row: { gscClicks: number; gscImpressions: number; gscCtr: number | null; gscPosition: number | null; views7d: number; searchVisits7d: number; aiVisits7d: number; seoScore: number; aiScore: number } | null): Record<string, number | null> {
  return {
    gscClicks: row?.gscClicks ?? 0,
    gscImpressions: row?.gscImpressions ?? 0,
    gscCtr: row?.gscCtr ?? null,
    gscPosition: row?.gscPosition ?? null,
    views7d: row?.views7d ?? 0,
    searchVisits7d: row?.searchVisits7d ?? 0,
    aiVisits7d: row?.aiVisits7d ?? 0,
    seoScore: row?.seoScore ?? 0,
    aiScore: row?.aiScore ?? 0,
  }
}

export type ApplyResult = { ok: true } | { ok: false; status: "STALE" | "FAILED" | "INVALID"; error: string }

async function close(proposalId: string, taskId: string, status: "STALE" | "FAILED", error: string) {
  await prisma.$transaction([
    prisma.seoAgentProposal.update({ where: { id: proposalId }, data: { status, rejectReason: error.slice(0, 500) } }),
    prisma.seoAgentTask.update({ where: { id: taskId }, data: { status, openKey: null, error: error.slice(0, 500) } }),
  ])
}

/** Writes body-text fields to the content row, keeping a ContentRevision of each. */
async function writeContent(type: SeoEntityType, id: string, values: Record<string, string>, beforeValues: Record<string, string | null | undefined>, proposalId: string, actorId: string | null, source: "AGENT" | "HUMAN") {
  const html = new Set<string>(HTML_FIELDS[type] ?? [])
  const data: Record<string, string> = {}
  // The same sanitizer as the admin editors; the markup check already rejected anything it would strip.
  for (const [k, v] of Object.entries(values)) data[k] = html.has(k) ? sanitizeRichHtml(v) : v
  const model = prisma[MODEL[type]] as unknown as { update: (a: unknown) => Promise<{ slug: string }> }
  const row = await model.update({ where: { id }, data, select: { slug: true } })
  await prisma.contentRevision.createMany({
    data: Object.entries(data).map(([field, after]) => ({ entityType: type, entityId: id, field, before: beforeValues[field] ?? null, after, source, proposalId, createdById: actorId })),
  })
  revalidatePublicContent(SEO_CONTENT_KIND[type], row.slug)
  noteChanged(type, row.slug)
}

export async function applyProposal(proposalId: string, opts: { actorId?: string | null; auto?: boolean } = {}): Promise<ApplyResult> {
  const p = await prisma.seoAgentProposal.findUnique({ where: { id: proposalId } })
  if (!p) return { ok: false, status: "INVALID", error: "Proposal not found" }
  if (p.status !== "PENDING") return { ok: false, status: "INVALID", error: `This proposal is ${p.status.toLowerCase()}` }
  if (!isSeoEntityType(p.entityType) || !(p.agent in AGENT_BY_ID)) return { ok: false, status: "INVALID", error: "Unknown page or agent" }
  const agent = p.agent as AgentId
  if (opts.auto && !AGENT_BY_ID[agent].autopilotAllowed) return { ok: false, status: "INVALID", error: `${AGENT_BY_ID[agent].label} never applies on its own` }
  const checks = (p.checks as { status: string }[] | null) ?? []
  if (checks.some((c) => c.status === "fail")) return { ok: false, status: "INVALID", error: "This draft failed a safety check and cannot be applied. Edit it until every check passes." }

  const state = await loadPageState(p.entityType, p.entityId, agent)
  if (!state) {
    await close(p.id, p.taskId, "FAILED", "The page no longer exists")
    return { ok: false, status: "FAILED", error: "The page no longer exists" }
  }
  if (p.sourceHash && state.hash !== p.sourceHash) {
    await close(p.id, p.taskId, "STALE", "The page changed after this draft was written")
    return { ok: false, status: "STALE", error: "The page changed after this draft was written. It will be re-drafted on the next run." }
  }

  const change = p.after as ChangeSet
  const actorId = opts.actorId ?? null
  try {
    if (change.content && Object.keys(change.content).length) {
      await writeContent(p.entityType, p.entityId, change.content, state.content ?? {}, p.id, actorId, "AGENT")
    }
    if (change.seo && Object.keys(change.seo).length) {
      const parsed = overridePatchSchema.safeParse(change.seo)
      if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message ?? "Invalid SEO change", 400)
      await savePageOverride(p.entityType, p.entityId, parsed.data, actorId ?? undefined, opts.auto ? "SEO_AGENT_AUTO" : "SEO_AGENT_APPLY")
    } else {
      // Body-only change: re-audit the page and ping IndexNow.
      await savePageOverride(p.entityType, p.entityId, {}, actorId ?? undefined, opts.auto ? "SEO_AGENT_AUTO" : "SEO_AGENT_APPLY").catch(logAndReturn("seo-agent/apply", null))
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    await close(p.id, p.taskId, "FAILED", msg)
    return { ok: false, status: "FAILED", error: msg }
  }

  noteChanged(p.entityType, state.doc.slug)
  const now = new Date()
  await prisma.$transaction([
    prisma.seoAgentProposal.update({
      where: { id: p.id },
      data: { status: "APPLIED", appliedAt: now, decidedAt: now, decidedById: actorId, autoApplied: !!opts.auto, baseline: { ...state.metrics, at: now.toISOString() } as Prisma.InputJsonValue },
    }),
    prisma.seoAgentTask.update({ where: { id: p.taskId }, data: { status: "APPLIED", openKey: null } }),
  ])
  await writeAuditEvent({
    action: "UPDATE",
    entityType: "SeoAgentProposal",
    entityId: p.id,
    actorId,
    actorRole: opts.auto ? "SEO_AGENT" : "SUPER_ADMIN",
    summary: `${opts.auto ? "Autopilot applied" : "Approved"} ${AGENT_BY_ID[agent].label} change on ${p.path}`,
    diff: { before: (p.before as unknown as ProposalBefore).view, after: change as unknown as Record<string, unknown> },
    source: opts.auto ? "CRAWLER" : "ADMIN_UI",
  })
  return { ok: true }
}

export async function rejectProposal(proposalId: string, actorId: string | null, reason?: string | null) {
  const p = await prisma.seoAgentProposal.findUnique({ where: { id: proposalId }, select: { id: true, taskId: true, status: true } })
  if (!p) throw Object.assign(new Error("Proposal not found"), { code: "P2025" })
  if (p.status !== "PENDING" && p.status !== "BLOCKED") throw new UserFacingError(`This proposal is ${p.status.toLowerCase()}`, 409)
  const now = new Date()
  await prisma.$transaction([
    prisma.seoAgentProposal.update({ where: { id: p.id }, data: { status: "REJECTED", decidedAt: now, decidedById: actorId, rejectReason: reason?.slice(0, 500) ?? null } }),
    prisma.seoAgentTask.update({ where: { id: p.taskId }, data: { status: "REJECTED", openKey: null } }),
  ])
}

/** Restores what the proposal replaced. Works for human-approved and autopilot changes alike. */
export async function revertProposal(proposalId: string, actorId: string | null, why = "Reverted by a super admin") {
  const p = await prisma.seoAgentProposal.findUnique({ where: { id: proposalId } })
  if (!p) throw Object.assign(new Error("Proposal not found"), { code: "P2025" })
  if (p.status !== "APPLIED") throw new UserFacingError("Only applied changes can be reverted", 409)
  if (!isSeoEntityType(p.entityType)) throw new UserFacingError("Unknown content type", 400)
  const before = p.before as unknown as ProposalBefore
  const after = p.after as unknown as ChangeSet
  if (after.content && before.content) {
    const restore = Object.fromEntries(Object.keys(after.content).map((k) => [k, before.content?.[k] ?? ""]))
    await writeContent(p.entityType, p.entityId, restore, after.content, p.id, actorId, "HUMAN")
  }
  if (after.seo) {
    const restore = Object.fromEntries(Object.keys(after.seo).map((k) => [k, (before.seo as Record<string, unknown> | undefined)?.[k] ?? (k === "noindex" ? false : null)]))
    const parsed = overridePatchSchema.safeParse(restore)
    if (!parsed.success) throw new UserFacingError("The stored before-state is no longer valid", 409)
    const r = await savePageOverride(p.entityType, p.entityId, parsed.data, actorId ?? undefined, "SEO_AGENT_REVERT")
    noteChanged(p.entityType, r.doc.slug)
  }
  const now = new Date()
  await prisma.$transaction([
    prisma.seoAgentProposal.update({ where: { id: p.id }, data: { status: "REVERTED", revertedAt: now, revertedById: actorId, rejectReason: why.slice(0, 500) } }),
    prisma.seoAgentTask.update({ where: { id: p.taskId }, data: { status: "REVERTED" } }),
  ])
  await writeAuditEvent({
    action: "UPDATE",
    entityType: "SeoAgentProposal",
    entityId: p.id,
    actorId,
    actorRole: actorId ? "SUPER_ADMIN" : "SEO_AGENT",
    summary: `Reverted ${AGENT_BY_ID[p.agent as AgentId]?.label ?? p.agent} change on ${p.path}: ${why}`,
    source: actorId ? "ADMIN_UI" : "CRAWLER",
  })
}
