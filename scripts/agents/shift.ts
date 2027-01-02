/**
 * One shift of the newsroom, started by a scheduled task of the Claude app (docs/newsroom-schedule.md).
 *
 *   npm run newsroom -- --shift=main       everything, once a day
 *   npm run newsroom -- --shift=evening    central, state and private sources
 *   npm run newsroom -- --shift=quick      busy boards and expected results
 *   npm run newsroom -- --shift=news       big news for QuickX
 *   add --dry-run to change nothing, --limit=20 to read at most 20 notices
 */
import "../ingest/env" // must stay first
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { contactRetryTask } from "../contact-retry"
import { expiryTask } from "../ingest/expire"
import { noticesTask, type NoticeOrder } from "../ingest/notices"
import { mergeRevalidations, revalidateSite, type Revalidation } from "../ingest/site"
import { directTransport } from "../ingest/transport"
import { newsTask } from "../news/desk"
import { feedsTask } from "../private-feeds"
import { followAlertsTask } from "./follow-alerts"
import { careTask } from "./janitor"
import { examDatesTask } from "./research-dates"
import { scoutTask } from "./scout"
import { seoTasks } from "./seo-steps"
import { waitForShiftLock } from "./shift-lock"
import { isStartedDirectly, numberOption } from "./standalone"
import { DatabaseWindow, runTasks, type ShiftTask, type TaskOptions } from "./task"

export const SHIFTS = ["main", "evening", "quick", "news"] as const
export type ShiftName = (typeof SHIFTS)[number]
type NoticeShift = Exclude<ShiftName, "news">

type NoticePlan = Pick<NoticeOrder, "tier" | "limit" | "timeBudgetMs" | "canWait" | "readsSettings">

const MINUTE = 60_000
const NOTICE_PLANS: Record<NoticeShift, NoticePlan> = {
  main: { limit: 120, timeBudgetMs: 75 * MINUTE, readsSettings: true },
  evening: { tier: "frequent", limit: 60, timeBudgetMs: 40 * MINUTE },
  quick: { tier: "due", limit: 15, timeBudgetMs: 20 * MINUTE, canWait: true },
}
const EXAMS_PER_DAY = 7
/** When the PC was off, missed shifts start together. The daily ones wait their turn; the next quick check comes soon anyway. */
const LOCK_WAITS: Record<ShiftName, number> = { main: 60 * MINUTE, evening: 60 * MINUTE, quick: 0, news: 45 * MINUTE }
/** Neon goes to sleep this long after its last query. */
const NEON_SLEEP_DELAY_S = 300
const PENDING_REFRESH_FILE = path.resolve(".ingest-memory/refresh.json")

export function planShift(shift: NoticeShift, notices: ShiftTask, today: Date): ShiftTask[] {
  if (shift === "quick") return [notices]
  if (shift === "evening") return [notices, contactRetryTask(), feedsTask({ findsCompanies: false })]
  const isSunday = today.toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }) === "Sun"
  return [
    expiryTask(),
    notices,
    contactRetryTask(),
    feedsTask({ findsCompanies: true }),
    careTask({ onlyLists: process.env.AGENT_JANITOR !== "on" }),
    examDatesTask(EXAMS_PER_DAY),
    ...(isSunday ? [scoutTask()] : []),
    ...seoTasks(),
  ]
}

/** A quick check without news must not wake the database, and news is never sent as an alert. */
export function hasNewsForFollowers(shift: ShiftName, changes: Revalidation[]): boolean {
  if (shift === "news") return false
  return shift !== "quick" || changes.length > 0
}

function requestedShift(): ShiftName {
  const name = process.argv.find((arg) => arg.startsWith("--shift="))?.split("=")[1]
  const shift = SHIFTS.find((known) => known === name)
  if (!shift) throw new Error(`Choose --shift=${SHIFTS.join(", --shift=")}`)
  return shift
}

/** Pages the site could not refresh last time are asked for again; otherwise they would stay old for weeks. */
async function refreshPages(changes: Revalidation[], log: (message: string) => void): Promise<number> {
  const waiting = existsSync(PENDING_REFRESH_FILE) ? (JSON.parse(readFileSync(PENDING_REFRESH_FILE, "utf8")) as Revalidation[]) : []
  const missed = await revalidateSite(mergeRevalidations([...waiting, ...changes]), log)
  if (!missed.length) {
    rmSync(PENDING_REFRESH_FILE, { force: true })
    return 0
  }
  mkdirSync(path.dirname(PENDING_REFRESH_FILE), { recursive: true })
  writeFileSync(PENDING_REFRESH_FILE, JSON.stringify(missed))
  return missed.length
}

async function tasksFor(shift: ShiftName, { database, isDryRun, log }: TaskOptions): Promise<ShiftTask[]> {
  if (shift === "news") return [newsTask({ isDryRun, log })]
  const plan = NOTICE_PLANS[shift]
  const order: NoticeOrder = { ...plan, label: `shift-${shift}`, isDryRun, scheduled: true, trustsMemory: true, limit: numberOption("limit", plan.limit!) }
  return planShift(shift, noticesTask(order, { transport: await directTransport(), database, log }), new Date())
}

async function runShift(shift: ShiftName): Promise<void> {
  const log = (message: string) => console.log(message)
  const startedAt = Date.now()
  const isDryRun = process.argv.includes("--dry-run")
  const database = new DatabaseWindow()
  const options: TaskOptions = { log, isDryRun, database }

  const { changes, failures } = await runTasks(await tasksFor(shift, options), options)
  const missedRefreshes = isDryRun ? 0 : await refreshPages(changes, log)
  if (hasNewsForFollowers(shift, changes)) {
    const alerts = await runTasks([followAlertsTask({ isDaily: shift === "main" })], options)
    for (const [task, problem] of alerts.failures) failures.set(task, problem)
  }

  const summary = {
    shift,
    minutes: Math.round((Date.now() - startedAt) / MINUTE),
    databaseOpenings: database.openings,
    databaseSeconds: database.seconds,
    neonAwakeMinutesAtMost: Math.ceil((database.seconds + database.openings * NEON_SLEEP_DELAY_S) / 60),
    changedPages: changes.reduce((sum, { slugs }) => sum + slugs.length, 0),
    missedRefreshes,
    failures: Object.fromEntries(failures),
  }
  log(`SHIFT SUMMARY ${JSON.stringify(summary)}`)
  if (failures.size || missedRefreshes) process.exitCode = 1
}

async function main(): Promise<void> {
  const shift = requestedShift()
  process.env.INGEST_ENGINE ||= "claude"
  const giveBackLock = await waitForShiftLock(LOCK_WAITS[shift])
  if (!giveBackLock) {
    console.log("Another shift is still running - this one is skipped.")
    return
  }
  try {
    await runShift(shift)
  } finally {
    giveBackLock()
  }
}

if (isStartedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
