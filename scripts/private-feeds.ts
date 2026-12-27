import "./ingest/env"
import { runDueFeeds } from "../src/lib/private-jobs/feed-sync"
import { fillMissingLogos } from "../src/lib/private-jobs/logo"
import { runDiscovery } from "../src/lib/private-jobs/discovery"
import { prisma } from "../src/lib/prisma"
import { isStartedDirectly, runStandalone } from "./agents/standalone"
import type { ShiftTask } from "./agents/task"
import type { Revalidation } from "./ingest/site"

const FEED_BUDGET_MS = Number(process.env.FEEDS_BUDGET_MS) || 8 * 60_000
const DISCOVERY_BUDGET_MS = Number(process.env.FEEDS_DISCOVERY_BUDGET_MS) || 2 * 60_000
const RUNS_PER_DAY = 2
const DEFAULT_DAILY_NEW_CAP = 100
const LOGO_BUDGET_MS = Number(process.env.FEEDS_LOGO_BUDGET_MS) || 2 * 60_000

async function changedSlugs(ids: string[]): Promise<string[]> {
  if (!ids.length) return []
  const jobs = await prisma.privateJob.findMany({ where: { id: { in: ids } }, select: { slug: true } })
  return jobs.map((job) => job.slug)
}

function newPostingsPerRun(): number {
  const cap = Number(process.env.FEEDS_DAILY_NEW_CAP?.trim() || DEFAULT_DAILY_NEW_CAP)
  if (!Number.isFinite(cap)) throw new Error("FEEDS_DAILY_NEW_CAP must be a number")
  return Math.floor(cap / RUNS_PER_DAY)
}

async function syncFeeds(findsCompanies: boolean): Promise<Revalidation[]> {
  const { ran, remaining, paused } = await runDueFeeds({
    budgetMs: FEED_BUDGET_MS,
    revalidate: false,
    ignorePause: process.env.FEEDS_MANUAL === "true",
    allFeeds: process.env.FEEDS_ALL_SOURCES === "true",
    maxNew: newPostingsPerRun(),
  })
  if (paused) {
    console.log("Feed sync is paused in Admin → Job feeds")
    return []
  }
  const discovery = findsCompanies ? await runDiscovery({ budgetMs: DISCOVERY_BUDGET_MS, limit: 40, concurrency: 6 }).catch(() => null) : null
  const logos = findsCompanies ? await fillMissingLogos({ limit: 40, budgetMs: LOGO_BUDGET_MS }).catch(() => null) : null
  const changed = ran.reduce((n, r) => n + r.stats.created + r.stats.updated + r.stats.reopened + r.stats.closed, 0)
  console.log(
    JSON.stringify({
      feeds: ran.length,
      remaining,
      changed,
      problems: ran.filter((r) => r.status === "ERROR" || r.status === "HELD").length,
      discovery: discovery ? { checked: discovery.checked, found: discovery.found, added: discovery.added } : null,
      logos: logos ? { checked: logos.checked, found: logos.found } : null,
    })
  )
  if (!changed && !discovery?.added && !logos?.found) return []
  return [{ kind: "private-job", slugs: await changedSlugs(ran.flatMap((r) => r.changedIds ?? [])) }]
}

/** Company boards are read and saved feed by feed, so this task needs the database all the time. */
export function feedsTask({ findsCompanies }: { findsCompanies: boolean }): ShiftTask {
  return { name: "private job feeds", write: () => syncFeeds(findsCompanies) }
}

if (isStartedDirectly(import.meta.url)) void runStandalone(feedsTask({ findsCompanies: true }))
