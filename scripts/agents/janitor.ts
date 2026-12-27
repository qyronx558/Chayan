/**
 * Daily care of live posts: repairs Apply links, removes dead ones, looks for application
 * links that were not open yet, and unpublishes posts that are not what they claim to be.
 *
 *   npx tsx scripts/agents/janitor.ts [--dry-run] [--judge=200] [--links=150] [--watches=30]
 */
import "../ingest/env"
import pLimit from "p-limit"
import { z } from "zod"
import { unpublishPost, updatePost, type AgentRun, type PostChange } from "../../src/lib/agents/operator"
import { RemovalBrake } from "../../src/lib/agents/removal-brake"
import { repairApplyLink } from "../../src/lib/agents/repairs"
import { markJudged, postsToJudge, type LivePost } from "../../src/lib/agents/unjudged-posts"
import { LlmUnavailableError } from "../../src/lib/ingest/extract"
import { todayIST } from "../../src/lib/ingest/normalize"
import { linkWithRole, parseOfficialLinks } from "../../src/lib/links/official-links"
import { prisma } from "../../src/lib/prisma"
import { loadNotice } from "../ingest/documents"
import { engineName } from "../ingest/engine"
import { politeGet } from "../ingest/http"
import { correctLink } from "../ingest/link-check"
import { findOfficialLinks } from "../ingest/newsroom"
import { revalidationsFor } from "../ingest/site"
import { loadSources } from "../ingest/sources"
import { askAgent } from "./claude"
import { isStartedDirectly, numberOption, runStandalone } from "./standalone"
import type { ShiftTask } from "./task"

export interface CareLimits {
  judge: number
  links: number
  watches: number
}

/** A change decided while the database is closed, and made once it is open. */
interface Decision {
  label: string
  make: (run: AgentRun) => Promise<PostChange>
}

export const CARE_LIMITS: CareLimits = { judge: 200, links: 150, watches: 30 }
const JUDGED_PER_CALL = 25
const APPLY_WORDS = /apply|online|regist|login|application|आवेदन/i
const verdictSchema = z.object({ verdicts: z.array(z.object({ number: z.number().int(), verdict: z.enum(["keep", "wrong"]), reason: z.string().max(300) })) })

const jobsWithApplyLink = () =>
  prisma.job.findMany({
    where: { moderation: "APPROVED", status: { not: "EXPIRED" }, applyLink: { not: null } },
    select: { id: true, slug: true, applyLink: true, officialWebsite: true, officialNotification: true, officialLinks: true },
  })

const linksToOpen = (limit: number) =>
  prisma.job.findMany({
    where: { moderation: "APPROVED", status: "ACTIVE", applyLink: { not: null }, OR: [{ lastDate: null }, { lastDate: { gte: new Date() } }] },
    select: { id: true, slug: true, applyLink: true },
    orderBy: { lastDate: "asc" },
    take: limit,
  })

/** Jobs whose form was not open yet, or whose Apply link disappeared. */
const missingApplyLinks = (limit: number, now: Date) =>
  prisma.followUpWatch.findMany({
    where: { stage: "APPLY_LINK", doneAt: null, dueFrom: { lte: now }, dueUntil: { gte: now }, job: { moderation: "APPROVED", status: { not: "EXPIRED" }, applyLink: null } },
    select: { id: true, sourceId: true, job: { select: { id: true, slug: true, title: true, officialNotification: true, officialLinks: true } } },
    orderBy: { dueUntil: "asc" },
    take: limit,
  })

type Repairable = Awaited<ReturnType<typeof jobsWithApplyLink>>[number]
type OpenLink = Awaited<ReturnType<typeof linksToOpen>>[number]
type Watch = Awaited<ReturnType<typeof missingApplyLinks>>[number]

function repairLinks(jobs: Repairable[]): Decision[] {
  return jobs.flatMap((job) => {
    const repair = repairApplyLink(job)
    return repair ? [{ label: `repair ${job.slug}: ${repair.reason}`, make: (run) => updatePost(run, { entity: "Job", id: job.id }, repair.changes, repair.reason) }] : []
  })
}

/** Only a page that is really gone is removed; a site that does not answer may be back tomorrow. */
async function removeDeadLinks(jobs: OpenLink[]): Promise<Decision[]> {
  const inParallel = pLimit(6)
  const checked = await Promise.all(jobs.map((job) => inParallel(async () => ({ job, page: await politeGet(job.applyLink!, { retries: 1 }).catch(() => null) }))))
  return checked.flatMap(({ job, page }) => {
    if (!page || correctLink({ role: "apply", label: "", url: job.applyLink! }, page) !== null) return []
    return [{ label: `remove dead link of ${job.slug}`, make: (run) => updatePost(run, { entity: "Job", id: job.id }, { applyLink: null }, `Apply link answers HTTP ${page.status}: ${job.applyLink}`) }]
  })
}

async function findApplyLinks(watches: Watch[]): Promise<Decision[]> {
  const boards = new Map(loadSources().map((source) => [source.id, source.url]))
  const decisions: Decision[] = []
  for (const { id, sourceId, job } of watches) {
    if (!job.officialNotification) continue
    const found = await readApplyLink(job.title, job.officialNotification, boards.get(sourceId)).catch((error) => {
      if (error instanceof LlmUnavailableError) throw error
      console.error(`${job.slug}: ${error instanceof Error ? error.message : error}`)
      return null
    })
    if (!found) continue
    const officialLinks = [...parseOfficialLinks(job.officialLinks).filter((link) => link.url !== found.url), found]
    decisions.push({
      label: `add Apply link to ${job.slug}: ${found.url}`,
      make: async (run) => {
        const change = await updatePost(run, { entity: "Job", id: job.id }, { applyLink: found.url, officialLinks }, "The application page is open")
        await prisma.followUpWatch.update({ where: { id }, data: { doneAt: new Date() } })
        return change
      },
    })
  }
  return decisions
}

async function readApplyLink(title: string, noticeUrl: string, boardUrl: string | undefined) {
  const [notice, board] = await Promise.all([loadNotice(noticeUrl), boardUrl ? loadNotice(boardUrl).catch(() => null) : null])
  const links = [...notice.links, ...(board?.links ?? []).filter((link) => APPLY_WORDS.test(link.label ?? ""))]
  const input = { today: todayIST(), item: { sourceId: "follow-up", url: noticeUrl, title, links: [] }, text: notice.text, pdf: notice.pdfBase64 ? { base64: notice.pdfBase64 } : null }
  return linkWithRole(await findOfficialLinks({ input, links }, askAgent), "apply") ?? null
}

async function judge(posts: LivePost[]): Promise<{ decisions: Decision[]; judged: LivePost[] }> {
  const brake = new RemovalBrake(posts.length)
  const decisions: Decision[] = []
  const judged: LivePost[] = []
  for (let start = 0; start < posts.length; start += JUDGED_PER_CALL) {
    const batch = posts.slice(start, start + JUDGED_PER_CALL)
    const prompt = batch.map((post, index) => `${index + 1}. SECTION: ${post.section}\nTITLE: ${post.title}\nOVERVIEW: ${post.overview}`).join("\n\n")
    const { verdicts } = await askAgent({ agent: "janitor", prompt, schema: verdictSchema })
    for (const { number, verdict, reason } of verdicts) {
      const post = batch[number - 1]
      if (verdict !== "wrong" || !post) continue
      if (!brake.allow()) throw new Error(`emergency brake: more than ${brake.limit} of ${posts.length} posts would be unpublished, so nothing was changed`)
      decisions.push({ label: `unpublish ${post.entity} "${post.title}": ${reason}`, make: (run) => unpublishPost(run, post, reason) })
    }
    judged.push(...batch)
  }
  return { decisions, judged }
}

/** With onlyLists, the changes are printed and not made. */
export function careTask({ limits = CARE_LIMITS, onlyLists = false }: { limits?: CareLimits; onlyLists?: boolean } = {}): ShiftTask {
  const usesAgents = engineName() === "claude"
  const run: AgentRun = { runId: `janitor:${new Date().toISOString()}`, agent: "janitor" }
  let repairable: Repairable[] = []
  let openLinks: OpenLink[] = []
  let watches: Watch[] = []
  let unjudged: LivePost[] = []
  let judged: LivePost[] = []
  const decisions: Decision[] = []

  const read = async () => {
    repairable = await jobsWithApplyLink()
    openLinks = await linksToOpen(limits.links)
    if (!usesAgents) return
    watches = await missingApplyLinks(limits.watches, new Date())
    unjudged = await postsToJudge(limits.judge)
  }

  const work = async () => {
    decisions.push(...repairLinks(repairable), ...(await removeDeadLinks(openLinks)))
    try {
      decisions.push(...(await findApplyLinks(watches)))
      const verdict = await judge(unjudged)
      judged = verdict.judged
      decisions.push(...verdict.decisions)
    } catch (error) {
      if (!(error instanceof LlmUnavailableError)) throw error
      console.error(`${error.message} - the rest is checked next time`)
    }
    for (const { label } of decisions) console.log(`would ${label}`)
    console.log(`judged ${judged.length} posts, ${decisions.length} change(s) to make`)
  }

  const write = async () => {
    const changes: PostChange[] = []
    for (const { label, make } of decisions) {
      const change = await make(run).catch((error: unknown) => {
        console.error(`could not ${label}: ${error instanceof Error ? error.message : error}`)
        return null
      })
      if (change) changes.push(change)
    }
    if (judged.length) await markJudged(judged)
    console.log(`${changes.length} change(s) made. Undo all of them with: npx tsx scripts/agents/undo.ts --live --run=${run.runId}`)
    return revalidationsFor(changes)
  }

  return { name: "care for live posts", read, work, write, hasResults: () => !onlyLists && (decisions.length > 0 || judged.length > 0) }
}

if (isStartedDirectly(import.meta.url)) {
  void runStandalone(careTask({ limits: { judge: numberOption("judge", CARE_LIMITS.judge), links: numberOption("links", CARE_LIMITS.links), watches: numberOption("watches", CARE_LIMITS.watches) } }))
}
