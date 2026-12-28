import { writeFileSync } from "node:fs"
import path from "node:path"
import pLimit from "p-limit"
import { parseListing } from "../../src/lib/ingest/adapters"
import { triageNotice } from "../../src/lib/ingest/classify"
import { applySourceOverrides, tierEnabled } from "../../src/lib/ingest/control"
import { createExtractor, llmConfig, LlmUnavailableError } from "../../src/lib/ingest/extract"
import { isStaleListing, todayIST } from "../../src/lib/ingest/normalize"
import type { IngestPost } from "../../src/lib/ingest/schema"
import type { IngestKind, ListingItem, SourceDef } from "../../src/lib/ingest/types"
import { askAgent } from "../agents/claude"
import type { DatabaseWindow, Log, ShiftTask } from "../agents/task"
import { loadNotice, type NoticeDocument } from "./documents"
import { engineName } from "./engine"
import { politeGet, RobotsDisallowed } from "./http"
import { RunMemory, type RunSettings } from "./memory"
import { claudeDesk, singleReaderDesk, type CaseResult, type NoticeDesk } from "./newsroom"
import { Outbox } from "./outbox"
import { slugsFor, type Revalidation } from "./site"
import { loadSources, selectSources, type SourceChoice } from "./sources"
import type { FailedNotice, IngestTransport, Published, RunSummary, SourceCheck } from "./transport"

export interface NoticeOrder extends SourceChoice {
  label: string
  isDryRun: boolean
  /** Obey the pause and tier switches in Admin → Content bot. */
  scheduled: boolean
  limit?: number
  maxPages?: number
  timeBudgetMs?: number
  /** Rely on what the last run on this computer knew, so nothing is looked up before the work. */
  trustsMemory?: boolean
  /** Look up the admin settings even when the last run's copy is recent. */
  readsSettings?: boolean
  /** Without new posts, keep the report for the next time the database is open. */
  canWait?: boolean
}

export interface NoticeTools {
  transport: IngestTransport | null
  database: DatabaseWindow
  log: Log
  memory?: RunMemory
  outbox?: Outbox
  sources?: SourceDef[]
  listNotices?: (source: SourceDef, maxPages: number, log: Log) => Promise<ListingItem[]>
  readDocument?: (url: string) => Promise<NoticeDocument>
  desk?: NoticeDesk
}

type TriagedSource = { src: SourceDef; items: ListingItem[]; relevant: ListingItem[] }
type NewNotice = { src: SourceDef; item: ListingItem }
type Stats = ReturnType<typeof newStats>

const DRY_RUN_CATEGORIES = ["Central Govt", "State Govt", "Banking", "Railways", "Defence", "Teaching", "Engineering", "Medical", "Police", "Judiciary", "Public Sector", "Research"]
const MAX_AGE_DAYS = Number(process.env.INGEST_MAX_AGE_DAYS || 45)
const DEFAULT_TIME_BUDGET_MS = Number(process.env.INGEST_TIME_BUDGET_MS) || 30 * 60_000
const DEFAULT_MAX_PAGES = Number(process.env.INGEST_MAX_PAGES || 2)
const LOOKUP_SIZE = 500
const BATCH_SIZE = 20

function newStats() {
  return { listed: 0, relevant: 0, unseen: 0, extracted: 0, errors: 0, blocked: 0 }
}

/** Lists the boards, has new notices read and checked, and saves the finished posts together. */
export function noticesTask(order: NoticeOrder, tools: NoticeTools): ShiftTask {
  const { transport, database, log } = tools
  const memory = tools.memory ?? RunMemory.load()
  const outbox = tools.outbox ?? (order.isDryRun || transport?.mode !== "direct" ? Outbox.inMemory() : Outbox.load())
  let settings = order.trustsMemory && !order.readsSettings ? memory.recent(new Date()) : null
  let wasRead = false

  const read = async () => {
    settings = await readSettings(transport!, order, log)
    wasRead = settings !== null
  }

  const work = async () => {
    const now = new Date()
    if (order.scheduled && settings && !settings.config.settings.enabled) {
      log("Content bot is paused in Admin → Content bot - nothing to do.")
      return
    }
    const sources = chooseSources(order, settings, tools.sources ?? loadSources(), log)
    const { triaged, health } = await listBoards(sources, order.maxPages ?? DEFAULT_MAX_PAGES, tools)
    const candidates = unknownNotices(triaged, memory, outbox)
    const needsLookup = transport !== null && !order.isDryRun && !(order.trustsMemory && memory.recent(now)) && candidates.length > 0
    const unseen = needsLookup ? await database.during(() => lookUpUnseen(candidates, transport, memory)) : candidates
    const maxPerSource = settings?.config.settings.maxNewPerSource ?? Number(process.env.INGEST_MAX_NEW_PER_SOURCE || 15)
    const notices = takeTurns(firstPerSource(unseen, maxPerSource))

    const stats = newStats()
    stats.listed = triaged.reduce((sum, entry) => sum + entry.items.length, 0)
    stats.relevant = triaged.reduce((sum, entry) => sum + entry.relevant.length, 0)
    stats.unseen = notices.length
    log(`  ${sources.length} boards: ${stats.listed} listed, ${stats.relevant} relevant, ${notices.length} new`)

    const desk = notices.length ? (tools.desk ?? createDesk(order, settings, log)) : null
    if (notices.length && !desk) {
      writeDryRun(notices.map(({ item }) => ({ ...item, triage: triageNotice(item.title, item.description) })), log)
      return
    }
    const session = new ReadingSession({ order, settings, stats, outbox, log, readDocument: tools.readDocument ?? loadNotice }, now)
    if (desk) await session.readAll(notices, desk)
    for (const { url } of session.unreadable) memory.rememberFailure(url)
    outbox.addReport(summaryOf(order.label, now, session, health, notices))
    if (order.isDryRun) writeDryRun([...outbox.posts], log)
    else memory.save()
  }

  const write = async (): Promise<Revalidation[]> => {
    if (!transport) return []
    const current = await readSettings(transport, order, log)
    if (order.scheduled && current && !current.config.settings.enabled) {
      log("  Content bot is paused: finished posts wait on this computer.")
      return []
    }
    const { published, counts } = await savePosts(outbox, transport, memory, log)
    const waiting = [...outbox.reports]
    for (const summary of waiting) {
      try {
        await transport.finish(summary === waiting.at(-1) ? withCounts(summary, counts) : summary)
        outbox.removeReport(summary)
      } catch (error) {
        log(`  ! report not saved, it is tried again next time: ${error instanceof Error ? error.message : error}`)
      }
    }
    if (current) memory.refresh({ ...current, dueSources: await transport.dueSources(new Date()) }, new Date())
    memory.save()
    return transport.mode === "direct" ? slugsFor(published) : []
  }

  return {
    name: "notices",
    read: transport && !settings ? read : undefined,
    work,
    write,
    hasResults: () => outbox.posts.length > 0 || (outbox.reports.length > 0 && (!order.canWait || wasRead)),
  }
}

async function readSettings(transport: IngestTransport, order: NoticeOrder, log: Log): Promise<RunSettings | null> {
  try {
    const [config, dueSources, taxonomy] = await Promise.all([transport.config(), transport.dueSources(new Date()), transport.taxonomy()])
    return { config, dueSources, taxonomy }
  } catch (error) {
    if (!order.isDryRun) throw error
    log(`  (admin settings not reachable - using .env defaults: ${error instanceof Error ? error.message : error})`)
    return null
  }
}

function chooseSources(order: NoticeOrder, settings: RunSettings | null, builtIn: SourceDef[], log: Log): SourceDef[] {
  const all = applySourceOverrides(builtIn, settings?.config.sources ?? [])
  const due = new Set(settings?.dueSources)
  if (!settings || !order.scheduled || order.source) return selectSources(all, order, due)
  const off = (["CENTRAL", "STATE", "DISTRICT"] as const).filter((level) => !tierEnabled(settings.config.settings, level))
  if (off.length) log(`  tiers switched off in admin: ${off.join(", ")}`)
  return selectSources(all.filter((source) => tierEnabled(settings.config.settings, source.level)), order, due)
}

async function fetchListing(src: SourceDef, maxPages: number, log: Log): Promise<ListingItem[]> {
  const items: ListingItem[] = []
  for (const start of [src.url, ...(src.extraUrls ?? [])]) {
    let url: string | null = start
    for (let page = 0; url && page < maxPages; page++) {
      const res = await politeGet(url)
      if (res.status >= 400) {
        log(`  ! ${src.id}: HTTP ${res.status} ${url}`)
        break
      }
      const parsed = parseListing(src, res.body.toString("utf8"), res.url)
      items.push(...parsed.items)
      if (parsed.empty) break
      url = parsed.nextPage
    }
  }
  return [...new Map(items.map((item) => [item.url, item])).values()]
}

async function listBoards(sources: SourceDef[], maxPages: number, { log, listNotices = fetchListing }: NoticeTools): Promise<{ triaged: TriagedSource[]; health: SourceCheck[] }> {
  const today = todayIST(new Date())
  const inParallel = pLimit(Number(process.env.INGEST_HOST_CONCURRENCY || 8))
  const checks = await Promise.all(
    sources.map((src) =>
      inParallel(async () => {
        try {
          const items = await listNotices(src, maxPages, log)
          return { src, items, error: items.length ? null : "no notices found on the page" }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          log(`  ! ${src.id}: ${message}`)
          return { src, items: [] as ListingItem[], error: message }
        }
      }),
    ),
  )
  return {
    triaged: checks.map(({ src, items }) => ({
      src,
      items,
      relevant: items.filter((item) => !isStaleListing(item, today, MAX_AGE_DAYS) && triageNotice(item.title, item.description).relevant),
    })),
    health: checks.map(({ src, error }) => ({ sourceId: src.id, error })),
  }
}

function unknownNotices(triaged: TriagedSource[], memory: RunMemory, outbox: Outbox): NewNotice[] {
  return triaged.flatMap(({ src, relevant }) => relevant.filter(({ url }) => !memory.isHandled(url) && !outbox.has(url)).map((item) => ({ src, item })))
}

async function lookUpUnseen(candidates: NewNotice[], transport: IngestTransport, memory: RunMemory): Promise<NewNotice[]> {
  const unseen = await unseenUrls(candidates.map(({ item }) => item.url), transport)
  memory.remember(candidates.filter(({ item }) => !unseen.has(item.url)).map(({ item }) => item.url))
  return candidates.filter(({ item }) => unseen.has(item.url))
}

async function unseenUrls(urls: string[], transport: IngestTransport): Promise<Set<string>> {
  const unseen = new Set<string>()
  for (let start = 0; start < urls.length; start += LOOKUP_SIZE) {
    for (const url of await transport.seen(urls.slice(start, start + LOOKUP_SIZE))) unseen.add(url)
  }
  return unseen
}

/** Listings are newest-first: the cap keeps a big archive's first visit from eating the budget. */
function firstPerSource(notices: NewNotice[], maxPerSource: number): NewNotice[] {
  const taken = new Map<string, number>()
  return notices.filter(({ src }) => {
    const count = (taken.get(src.id) ?? 0) + 1
    taken.set(src.id, count)
    return count <= maxPerSource
  })
}

/** Central, state and district in turn, so a long list of one kind never uses up the whole budget. */
export function takeTurns<T extends { src: Pick<SourceDef, "level"> }>(notices: T[]): T[] {
  const queues = (["CENTRAL", "STATE", "DISTRICT"] as const).map((level) => notices.filter(({ src }) => src.level === level))
  const longest = Math.max(...queues.map((queue) => queue.length))
  return Array.from({ length: longest }, (_, turn) => queues.flatMap((queue) => queue.slice(turn, turn + 1))).flat()
}

function createDesk(order: NoticeOrder, settings: RunSettings | null, log: Log): NoticeDesk | null {
  if (engineName() === "claude") return claudeDesk(askAgent)
  const model = settings?.config.settings.geminiModel
  try {
    return singleReaderDesk(createExtractor(llmConfig(model ? { ...process.env, GEMINI_MODEL: model } : process.env)))
  } catch (error) {
    if (!order.isDryRun) throw error
    log("  (no LLM key - dry run stops after listing + triage)")
    return null
  }
}

interface SessionContext {
  order: NoticeOrder
  settings: RunSettings | null
  stats: Stats
  outbox: Outbox
  log: Log
  readDocument: (url: string) => Promise<NoticeDocument>
}

/** Reads notices until they are done or a budget is used up; the rest waits for the next run. */
class ReadingSession {
  readonly unreadable: FailedNotice[] = []
  private readonly problems: string[] = []
  private readonly blockedHosts = new Map<string, number>()
  private readonly deadline: number
  private readonly today: string
  private remaining: number
  private stopReason: string | null = null

  constructor(private readonly context: SessionContext, now: Date) {
    const { order, settings } = context
    this.deadline = now.getTime() + (order.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS)
    this.today = todayIST(now)
    const adminLimit = settings?.config.settings.maxLlmCalls ?? Number(process.env.INGEST_MAX_LLM_CALLS || 120)
    this.remaining = order.scheduled ? Math.min(order.limit ?? adminLimit, adminLimit) : (order.limit ?? adminLimit)
  }

  async readAll(notices: NewNotice[], desk: NoticeDesk): Promise<void> {
    const inParallel = pLimit(desk.concurrency)
    await Promise.all(notices.map((notice) => inParallel(() => this.read(notice, desk))))
    if (this.stopReason) this.context.log(`  Stopped early (${this.stopReason}) - remaining notices are picked up next run`)
    for (const [host, count] of this.blockedHosts) {
      this.problems.push(robotsNote(host, count))
      this.context.log(`  ${robotsNote(host, count)}`)
    }
  }

  result() {
    return { stats: this.context.stats, problems: this.problems, unreadable: this.unreadable }
  }

  private async read({ src, item }: NewNotice, desk: NoticeDesk): Promise<void> {
    if (!this.hasBudget()) return
    const { settings, stats, outbox, log, readDocument } = this.context
    this.remaining--
    const startedAt = Date.now()
    try {
      const doc = await readDocument(item.url)
      const taxonomy = settings?.taxonomy ?? { categories: DRY_RUN_CATEGORIES, departments: [] }
      const input = { source: src, item, text: doc.text, pdf: doc.pdfBase64 ? { base64: doc.pdfBase64 } : null, ...taxonomy, today: this.today }
      const result = await desk.read({ input, links: [...item.links, ...doc.links] })
      stats.extracted++
      log(`    + [${result.provider}] ${result.extraction.kind} "${result.extraction.title ?? item.title}"${result.confirmed ? " confirmed" : ""} [${((Date.now() - startedAt) / 1000).toFixed(1)}s]`)
      outbox.addPost(toPost(src, item, doc, result))
    } catch (error) {
      this.recordProblem(error, { src, item })
    }
  }

  private hasBudget(): boolean {
    if (this.stopReason) return false
    if (this.remaining <= 0) this.stopReason = "notice budget used up"
    else if (Date.now() > this.deadline) this.stopReason = "time budget used up"
    return this.stopReason === null
  }

  private recordProblem(error: unknown, { src, item }: NewNotice): void {
    const { stats, log } = this.context
    const message = error instanceof Error ? error.message : String(error)
    if (error instanceof LlmUnavailableError) {
      // Every remaining notice would fail the same way: end the run now.
      this.stopReason = message
      this.problems.push(`stopped early: ${message}`)
    } else if (error instanceof RobotsDisallowed) {
      const { host } = new URL(item.url)
      stats.blocked++
      this.blockedHosts.set(host, (this.blockedHosts.get(host) ?? 0) + 1)
    } else {
      stats.errors++
      this.problems.push(`${item.url}: ${message}`)
      this.unreadable.push({ sourceId: src.id, url: item.url, reason: message })
      log(`    ! ${item.url}: ${message}`)
    }
  }
}

/**
 * One line per host whose robots.txt blocked notices. S3WaaS district PDFs live on
 * cdn.s3waas.gov.in, which serves "Disallow: /" to visitors outside India (GitHub's
 * runners are in the US) and no restriction inside India.
 */
export function robotsNote(host: string, count: number): string {
  const base = `robots.txt on ${host} does not allow this bot to read ${count} notice file(s) - left unread, retried next run.`
  return /(^|\.)s3waas\.gov\.in$/.test(host)
    ? `${base} This host only blocks visitors outside India: run the district tier from a machine in India (docs/content-ingest.md → "District PDFs").`
    : base
}

function toPost(src: SourceDef, item: ListingItem, doc: NoticeDocument, { extraction, confirmed }: CaseResult): IngestPost {
  const links = [...item.links, ...doc.links]
  return {
    sourceId: src.id,
    sourceUrl: item.url,
    officialNotification: doc.isPdf ? doc.finalUrl : (links.find((l) => /\.pdf(\?|$)/i.test(l.url))?.url ?? doc.finalUrl),
    level: src.level,
    state: src.state ?? null,
    district: src.district ?? null,
    allowHosts: src.allowHosts,
    sourceText: doc.text.slice(0, 40_000),
    links: links.slice(0, 60).map((l) => ({ url: l.url.slice(0, 1000), label: l.label.slice(0, 300) })),
    extraction: { ...extraction, department: extraction.department ?? src.department ?? null },
    confirmed,
  }
}

function summaryOf(label: string, startedAt: Date, session: ReadingSession, health: SourceCheck[], notices: NewNotice[]): RunSummary {
  const sourcesWithNews = new Set(notices.map(({ src }) => src.id))
  const boardProblems = health.filter((check) => check.error).map((check) => `${check.sourceId}: ${check.error}`)
  const { stats, problems, unreadable } = session.result()
  const lines = [...problems, ...boardProblems].slice(0, 20)
  return {
    report: {
      source: label,
      startedAt: startedAt.toISOString(),
      imported: 0,
      errors: stats.errors + boardProblems.length,
      detail: [JSON.stringify(stats), ...lines].join("\n").slice(0, 4000),
    },
    health: health.map((check) => ({ ...check, hasNews: sourcesWithNews.has(check.sourceId) })),
    unreadable,
  }
}

function withCounts(summary: RunSummary, counts: Record<string, number>): RunSummary {
  const { report } = summary
  return { ...summary, report: { ...report, imported: counts.POSTED ?? 0, errors: report.errors + (counts.FAILED ?? 0), detail: `${JSON.stringify(counts)} ${report.detail}`.slice(0, 4000) } }
}

async function savePosts(outbox: Outbox, transport: IngestTransport, memory: RunMemory, log: Log): Promise<{ published: Published[]; counts: Record<string, number> }> {
  const runId = `ingest:${new Date().toISOString()}`
  const published: Published[] = []
  const counts: Record<string, number> = {}
  const unseen = await unseenUrls(outbox.posts.map((post) => post.sourceUrl), transport)
  outbox.removePosts(outbox.posts.filter((post) => !unseen.has(post.sourceUrl)).map((post) => post.sourceUrl))
  while (outbox.posts.length) {
    const batch = outbox.posts.slice(0, BATCH_SIZE)
    const results = await transport.ingest(batch, runId).catch((error: unknown) => {
      log(`  ! ${outbox.posts.length} finished post(s) wait for the next run: ${error instanceof Error ? error.message : error}`)
      process.exitCode = 1
      return null
    })
    if (!results) break
    published.push(...publishedFrom(batch, results))
    memory.remember(results.filter((result) => result.status !== "FAILED").map((result) => result.sourceUrl))
    for (const { status, moderation, reason, sourceUrl } of results) {
      counts[status] = (counts[status] ?? 0) + 1
      if (status === "FAILED") memory.rememberFailure(sourceUrl)
      log(`    ${status}${moderation ? `/${moderation}` : ""} ${reason ? `(${reason}) ` : ""}${sourceUrl}`)
    }
    outbox.removePosts(batch.map((post) => post.sourceUrl))
  }
  if (published.length) log(`  published ${published.length} post(s) - undo with: npx tsx scripts/agents/undo.ts --live --run=${runId}`)
  return { published, counts }
}

export function publishedFrom(batch: IngestPost[], results: { status: string; moderation?: string; entityId?: string }[]): Published[] {
  return results.flatMap((r, i) =>
    r.status === "POSTED" && r.moderation === "APPROVED" && r.entityId && batch[i] && batch[i].extraction.kind !== "irrelevant"
      ? [{ kind: batch[i].extraction.kind as IngestKind, entityId: r.entityId }]
      : [],
  )
}

function writeDryRun(rows: unknown[], log: Log): void {
  const file = path.resolve("ingest-dry-run.json")
  writeFileSync(file, JSON.stringify(rows, null, 2))
  log(`Dry-run output written to ${file}`)
}
