import { prisma } from "@/lib/prisma"
import { linkList } from "@/lib/seo/entities"
import { seoPath, type SeoEntityType } from "@/lib/seo/types"
import { ZERO_USAGE } from "../types"
import type { AgentRunner } from "./common"

/**
 * Freshness keeper: no LLM. When a closed job has moved on, it points readers to the page they
 * need now (its result, else its admit card) at the top of the related links. The closed page
 * stays in search, because people still look it up.
 */

export async function loadSuccessors(pages: { entityType: SeoEntityType; entityId: string }[]): Promise<Map<string, { path: string; title: string }>> {
  const jobIds = pages.filter((p) => p.entityType === "JOB").map((p) => p.entityId)
  const out = new Map<string, { path: string; title: string }>()
  if (!jobIds.length) return out
  const [results, admits] = await Promise.all([
    prisma.result.findMany({ where: { jobId: { in: jobIds }, moderation: "APPROVED" }, select: { jobId: true, slug: true, title: true }, orderBy: { createdAt: "desc" } }),
    prisma.admitCard.findMany({ where: { jobId: { in: jobIds }, moderation: "APPROVED" }, select: { jobId: true, slug: true, title: true }, orderBy: { createdAt: "desc" } }),
  ])
  for (const a of admits) if (a.jobId && !out.has(a.jobId)) out.set(a.jobId, { path: seoPath("ADMIT_CARD", a.slug), title: `Admit card: ${a.title}` })
  // A result beats an admit card: it is what people search for after the exam.
  const seen = new Set<string>()
  for (const r of results) {
    if (!r.jobId || seen.has(r.jobId)) continue
    seen.add(r.jobId)
    out.set(r.jobId, { path: seoPath("RESULT", r.slug), title: `Result: ${r.title}` })
  }
  return out
}

export const runFreshness: AgentRunner = async (pages) =>
  pages.map((p) => {
    const was = linkList(p.overrides.relatedLinks)
    const base = {
      taskId: p.taskId,
      usage: ZERO_USAGE,
      before: { seo: { relatedLinks: was.length ? was : null }, view: { relatedLinks: was.map((l) => l.title).join("\n") } },
    }
    const closed = p.doc.closesAt && p.doc.closesAt.getTime() < Date.now()
    if (!closed) return { ...base, change: {}, skip: "Page is open again" }
    const next = p.successor
    if (!next) return { ...base, change: {}, skip: "No result or admit card to point to yet" }
    if (was[0]?.path === next.path) return { ...base, change: {}, skip: "Already points to the follow-up page" }
    return { ...base, change: { seo: { relatedLinks: [next, ...was.filter((l) => l.path !== next.path)].slice(0, 6) } } }
  })
