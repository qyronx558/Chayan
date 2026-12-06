import { prisma } from "@/lib/prisma"
import { SEO_ENTITY_LABEL, seoPath, type SeoEntityType } from "@/lib/seo/types"
import type { RelatedLink } from "../types"
import { ZERO_USAGE } from "../types"
import type { AgentPage, AgentRunner } from "./common"

/**
 * Internal linker: no LLM. Each page links to its own chain (job → admit card →
 * answer key → result → syllabus) and to the closest live pages of the same type
 * and organisation (pg_trgm title similarity, already used by content ops).
 */

const LINK_MAX = 6

const TABLE: Record<SeoEntityType, string> = {
  JOB: "Job",
  PRIVATE_JOB: "PrivateJob",
  RESULT: "Result",
  ADMIT_CARD: "AdmitCard",
  ANSWER_KEY: "AnswerKey",
  ADMISSION: "Admission",
  SYLLABUS: "Syllabus",
  BLOG: "BlogPost",
}
const CHAIN: SeoEntityType[] = ["RESULT", "ADMIT_CARD", "ANSWER_KEY", "SYLLABUS"]

const live = (type: SeoEntityType, a: string) =>
  type === "BLOG"
    ? `${a}."published" = true AND ${a}."moderation" = 'APPROVED'`
    : type === "PRIVATE_JOB"
      ? `${a}."status" = 'ACTIVE' AND ${a}."moderation" = 'APPROVED'`
      : `${a}."moderation" = 'APPROVED'`

/** Loads link candidates for many pages in a few queries (one per type). */
export async function loadLinkCandidates(pages: { entityType: SeoEntityType; entityId: string }[]): Promise<Map<string, RelatedLink[]>> {
  const out = new Map<string, RelatedLink[]>()
  const byType = new Map<SeoEntityType, string[]>()
  for (const p of pages) byType.set(p.entityType, [...(byType.get(p.entityType) ?? []), p.entityId])
  for (const [type, ids] of byType) {
    const t = TABLE[type]
    // Same department / company / category keeps the similarity scan on an index and the links relevant.
    const scope = type === "PRIVATE_JOB" ? "companyId" : type === "BLOG" ? "categoryId" : "departmentId"
    const hasJob = CHAIN.includes(type)
    // Similar pages of the same type (same department where there is one).
    const similar = await prisma.$queryRawUnsafe<{ src: string; slug: string; title: string }[]>(
      `SELECT s."id" AS src, x."slug", x."title" FROM "${t}" s
       CROSS JOIN LATERAL (
         SELECT o."slug", o."title" FROM "${t}" o
         WHERE o."id" <> s."id" AND ${live(type, "o")}
           AND o."${scope}" = s."${scope}"
         ORDER BY similarity(o."title", s."title") DESC LIMIT 4
       ) x
       WHERE s."id" = ANY($1::text[])`,
      ids
    )
    for (const r of similar) out.set(r.src, [...(out.get(r.src) ?? []), { path: seoPath(type, r.slug), title: r.title }])
    if (type === "JOB") {
      // A job links down its chain.
      for (const child of CHAIN) {
        const rows = await prisma.$queryRawUnsafe<{ src: string; slug: string; title: string }[]>(
          `SELECT "jobId" AS src, "slug", "title" FROM "${TABLE[child]}" WHERE "jobId" = ANY($1::text[]) AND "moderation" = 'APPROVED' ORDER BY "createdAt" DESC`,
          ids
        )
        for (const r of rows) out.set(r.src, [{ path: seoPath(child, r.slug), title: `${SEO_ENTITY_LABEL[child]}: ${r.title}` }, ...(out.get(r.src) ?? [])])
      }
    }
    if (hasJob) {
      // A result / admit card / … links up to its job and across to its siblings.
      const rows = await prisma.$queryRawUnsafe<{ src: string; kind: string; slug: string; title: string }[]>(
        `SELECT s."id" AS src, 'JOB' AS kind, j."slug", j."title" FROM "${t}" s JOIN "Job" j ON j."id" = s."jobId" WHERE s."id" = ANY($1::text[]) AND j."moderation" = 'APPROVED'
         ${CHAIN.filter((c) => c !== type)
           .map((c) => `UNION ALL SELECT s."id", '${c}', c."slug", c."title" FROM "${t}" s JOIN "${TABLE[c]}" c ON c."jobId" = s."jobId" WHERE s."id" = ANY($1::text[]) AND s."jobId" IS NOT NULL AND c."moderation" = 'APPROVED'`)
           .join("\n")}`,
        ids
      )
      for (const r of rows) {
        const kind = r.kind as SeoEntityType
        out.set(r.src, [{ path: seoPath(kind, r.slug), title: `${SEO_ENTITY_LABEL[kind]}: ${r.title}` }, ...(out.get(r.src) ?? [])])
      }
    }
  }
  for (const [k, v] of out) {
    const seen = new Set<string>()
    out.set(k, v.filter((l) => !seen.has(l.path) && seen.add(l.path)).slice(0, LINK_MAX))
  }
  return out
}

function current(p: AgentPage): RelatedLink[] {
  return Array.isArray(p.overrides.relatedLinks) ? (p.overrides.relatedLinks as RelatedLink[]) : []
}

export const runLinks: AgentRunner = async (pages) =>
  pages.map((p) => {
    const links = (p.linkCandidates ?? []).filter((l) => l.path !== p.doc.path)
    const was = current(p)
    const base = {
      taskId: p.taskId,
      usage: ZERO_USAGE,
      before: { seo: { relatedLinks: was.length ? was : null }, view: { relatedLinks: was.map((l) => l.title).join("\n") } },
    }
    if (links.length < 2) return { ...base, change: {}, skip: "Not enough related live pages yet" }
    if (was.length && links.every((l) => was.some((w) => w.path === l.path))) return { ...base, change: {}, skip: "Links already current" }
    return { ...base, change: { seo: { relatedLinks: links } } }
  })
