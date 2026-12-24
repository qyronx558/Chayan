import { loadSeoCredentials } from "./credentials"
import { refreshTrends } from "./insights"
import { flushIndexNow } from "./indexnow"
import { notifyGoogleOfJobs } from "./google-indexing"
import { syncSearchConsole } from "./gsc"
import { sendWeeklyReport } from "./report"
import { refreshTraffic, runSeoScan } from "./scan"
import { runVisibilityChecks } from "./visibility"

/**
 * Scheduled SEO work, one entry point for the GitHub Actions script and the cron route.
 *  - "frequent" (every 6 h, inside the ingest wake window): incremental scan, traffic, IndexNow flush, Google job notices
 *  - "daily" (once a day): full scan, traffic, Search Console, trends, AI visibility, weekly report
 * Network-heavy tasks (trends, GSC, AI engines) run before the DB writes they lead to.
 */

export const SEO_TASKS = ["scan", "full-scan", "traffic", "ping", "google", "gsc", "trends", "visibility", "report"] as const
export type SeoTask = (typeof SEO_TASKS)[number]

export const TIERS: Record<"frequent" | "daily", SeoTask[]> = {
  frequent: ["scan", "traffic", "ping", "google"],
  daily: ["trends", "gsc", "visibility", "full-scan", "traffic", "ping", "google", "report"],
}

export interface TaskOutcome {
  ok: boolean
  ms: number
  result?: unknown
  error?: string
}

export async function runSeoTasks(tasks: SeoTask[], opts: { maxDocs?: number; log?: (m: string) => void } = {}): Promise<Record<string, TaskOutcome>> {
  const log = opts.log ?? (() => {})
  const out: Record<string, TaskOutcome> = {}
  await loadSeoCredentials()
  for (const task of tasks) {
    const started = Date.now()
    try {
      let result: unknown
      switch (task) {
        case "scan":
          result = await runSeoScan({ mode: "incremental", maxDocs: opts.maxDocs, log })
          break
        case "full-scan":
          result = await runSeoScan({ mode: "full", maxDocs: opts.maxDocs, log })
          break
        case "traffic":
          result = await refreshTraffic()
          break
        case "ping":
          result = await flushIndexNow()
          break
        case "google":
          result = await notifyGoogleOfJobs()
          break
        case "gsc":
          result = await syncSearchConsole()
          break
        case "trends":
          result = await refreshTrends()
          break
        case "visibility":
          result = await runVisibilityChecks()
          break
        case "report":
          result = await sendWeeklyReport()
          break
      }
      out[task] = { ok: true, ms: Date.now() - started, result }
      log(`${task}: ok in ${Date.now() - started}ms`)
    } catch (e) {
      out[task] = { ok: false, ms: Date.now() - started, error: e instanceof Error ? e.message : String(e) }
      log(`${task}: FAILED ${out[task].error}`)
    }
  }
  return out
}

export function parseTasks(input: string | null | undefined): SeoTask[] {
  if (!input) return TIERS.frequent
  if (input === "frequent" || input === "daily") return TIERS[input]
  const list = input.split(",").map((t) => t.trim()).filter((t): t is SeoTask => (SEO_TASKS as readonly string[]).includes(t))
  return list.length ? list : TIERS.frequent
}
