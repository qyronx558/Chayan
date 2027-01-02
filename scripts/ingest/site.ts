import type { IngestKind } from "../../src/lib/ingest/types"
import type { PostEntity } from "../../src/lib/agents/entities"
import type { Published } from "./transport"

export const PAGE_KIND: Record<IngestKind, "job" | "result" | "admit-card" | "answer-key" | "admission" | "syllabus"> = {
  jobs: "job",
  results: "result",
  "admit-cards": "admit-card",
  "answer-keys": "answer-key",
  admissions: "admission",
  syllabus: "syllabus",
}

export type Revalidation = { kind: (typeof PAGE_KIND)[IngestKind] | "private-job" | "exam" | "blog"; slugs: string[] }

const KIND_OF_ENTITY: Record<PostEntity, Revalidation["kind"]> = {
  Job: "job",
  PrivateJob: "private-job",
  Result: "result",
  AdmitCard: "admit-card",
  AnswerKey: "answer-key",
  Admission: "admission",
  Syllabus: "syllabus",
  BlogPost: "blog",
}

/** One entry per kind. No slugs means "the lists of this kind". */
export function mergeRevalidations(changes: Revalidation[]): Revalidation[] {
  const merged = new Map<Revalidation["kind"], Set<string>>()
  for (const { kind, slugs } of changes) {
    const known = merged.get(kind) ?? new Set()
    for (const slug of slugs) known.add(slug)
    merged.set(kind, known)
  }
  return [...merged].map(([kind, slugs]) => ({ kind, slugs: [...slugs] }))
}

/** The pages of changed posts, one entry per kind. */
export function revalidationsFor(changes: { entity: PostEntity; slug: string }[]): Revalidation[] {
  const slugs = new Map<Revalidation["kind"], Set<string>>()
  for (const { entity, slug } of changes) {
    const kind = KIND_OF_ENTITY[entity]
    slugs.set(kind, (slugs.get(kind) ?? new Set()).add(slug))
  }
  return [...slugs].map(([kind, set]) => ({ kind, slugs: [...set].filter(Boolean) }))
}

export function groupPublished(published: Published[]): Map<IngestKind, string[]> {
  const byKind = new Map<IngestKind, string[]>()
  for (const p of published) byKind.set(p.kind, [...(byKind.get(p.kind) ?? []), p.entityId])
  return byKind
}

/** The new posts, plus the job and exam pages that now mention them. */
export async function slugsFor(published: Published[]): Promise<Revalidation[]> {
  if (!published.length) return []
  const { prisma } = await import("../../src/lib/prisma")
  const lookups: Record<IngestKind, (ids: string[]) => Promise<{ slug: string; job?: { slug: string } | null }[]>> = {
    jobs: (ids) => prisma.job.findMany({ where: { id: { in: ids } }, select: { slug: true } }),
    results: (ids) => prisma.result.findMany({ where: { id: { in: ids } }, select: { slug: true, job: { select: { slug: true } } } }),
    "admit-cards": (ids) => prisma.admitCard.findMany({ where: { id: { in: ids } }, select: { slug: true, job: { select: { slug: true } } } }),
    "answer-keys": (ids) => prisma.answerKey.findMany({ where: { id: { in: ids } }, select: { slug: true, job: { select: { slug: true } } } }),
    admissions: (ids) => prisma.admission.findMany({ where: { id: { in: ids } }, select: { slug: true } }),
    syllabus: (ids) => prisma.syllabus.findMany({ where: { id: { in: ids } }, select: { slug: true, job: { select: { slug: true } } } }),
  }
  const slugs = new Map<Revalidation["kind"], Set<string>>()
  const add = (kind: Revalidation["kind"], slug: string) => slugs.set(kind, (slugs.get(kind) ?? new Set()).add(slug))
  for (const [kind, ids] of groupPublished(published)) {
    for (const { slug, job } of await lookups[kind](ids)) {
      add(PAGE_KIND[kind], slug)
      if (job) add("job", job.slug)
    }
  }
  const releasedExams = await prisma.examEvent.findMany({ where: { releasedAt: { gte: new Date(Date.now() - RECENTLY_RELEASED_MS) } }, select: { slug: true } })
  for (const { slug } of releasedExams) add("exam", slug)
  return [...slugs].map(([kind, set]) => ({ kind, slugs: [...set] }))
}

const RECENTLY_RELEASED_MS = 2 * 3_600_000
const REFRESH_ATTEMPTS = 3
const RETRY_PAUSE_MS = 5_000

export async function siteOrigin(base: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const res = await fetchFn(`${base.replace(/\/+$/, "")}/`, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(30_000) })
  return new URL(res.url).origin
}

/** Returns the pages that could not be refreshed. */
export async function revalidateSite(
  changes: Revalidation[],
  log: (m: string) => void,
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<Revalidation[]> {
  if (!changes.length) return []
  const base = (env.APP_URL || env.INGEST_PUBLIC_URL || env.INGEST_API_URL || "").trim()
  const secret = env.CRON_SECRET?.trim()
  if (!base || !secret) {
    log("  APP_URL or CRON_SECRET missing: stored pages keep their old content until their timer ends (up to 30 days)")
    return changes
  }
  const origin = await siteOrigin(base, fetchFn).catch((error: unknown) => {
    log(`  ! site not reachable: ${error instanceof Error ? error.message : error}`)
    return null
  })
  if (!origin) return changes
  const missed: Revalidation[] = []
  for (const { kind, slugs } of changes) {
    for (let i = 0; i < Math.max(slugs.length, 1); i += 200) {
      const chunk = slugs.slice(i, i + 200)
      const body = slugs.length ? { kind, slugs: chunk } : { kind }
      const outcome = await askForRefresh(() =>
        fetchFn(`${origin}/api/cron/revalidate`, {
          method: "POST",
          headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
          body: JSON.stringify(body),
          redirect: "error",
          signal: AbortSignal.timeout(30_000),
        }),
      )
      log(`  revalidate ${kind} (${chunk.length || "hubs"}): ${outcome.text}`)
      if (!outcome.ok) missed.push({ kind, slugs: chunk })
    }
  }
  return mergeRevalidations(missed)
}

/** A missed refresh would leave an old page stored for weeks, so failures are tried again. */
async function askForRefresh(send: () => Promise<Response>, attempt = 1): Promise<{ ok: boolean; text: string }> {
  const outcome = await send().then((res) => ({ ok: res.ok, text: `HTTP ${res.status}` }), (error: unknown) => ({ ok: false, text: error instanceof Error ? error.message : String(error) }))
  if (outcome.ok || attempt === REFRESH_ATTEMPTS) return outcome
  await new Promise((resolve) => setTimeout(resolve, RETRY_PAUSE_MS * attempt))
  return askForRefresh(send, attempt + 1)
}
