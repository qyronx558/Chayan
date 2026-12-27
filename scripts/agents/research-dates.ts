/**
 * Fills and refreshes the expected-date pages (/exams/<slug>).
 *
 *   npx tsx scripts/agents/research-dates.ts [--limit=10] [--dry-run]
 *
 * An agent searches for real past dates; this script then opens every page it names and keeps
 * a date only when that page prints it. The estimate itself is calculated in src/lib/exams.
 */
import "../ingest/env"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { z } from "zod"
import { estimateRelease, upcomingCycle } from "../../src/lib/exams/estimate"
import { startNextCycles } from "../../src/lib/exams/releases"
import { EVENT_WORDS, type ExamEventKindName } from "../../src/lib/exams/stage"
import { LlmUnavailableError } from "../../src/lib/ingest/extract"
import { isOfficialUrl, todayIST } from "../../src/lib/ingest/normalize"
import { printedDates } from "../../src/lib/ingest/printed-facts"
import { prisma } from "../../src/lib/prisma"
import { slugify } from "../../src/lib/utils"
import { loadNotice } from "../ingest/documents"
import { askAgent } from "./claude"
import { isStartedDirectly, numberOption, runStandalone } from "./standalone"
import type { ShiftTask } from "./task"

interface CatalogEvent {
  kind: ExamEventKindName
  slug: string
  title: string
  exam: string
  category: string
  officialSite: string
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const pages = z.array(z.url({ protocol: /^https?$/ })).max(4)
const findingsSchema = z.object({
  past: z.array(z.object({ cycleYear: z.number().int().min(2015).max(2040), date: day, pages })).max(10),
  announced: z.object({ date: day, page: z.string() }).nullable(),
})
type Findings = z.infer<typeof findingsSchema>

export interface ProvenDate {
  year: number
  releasedOn: Date
  sources: string[]
}

type ReadPageDates = (url: string) => Promise<string[]>

const DEFAULT_LIMIT = 10
/** Editorial sites that report the day an event happened may prove it only in pairs. */
const MIN_INDEPENDENT_PAGES = 2

function loadCatalog(): CatalogEvent[] {
  const file = fileURLToPath(new URL("./exams.json", import.meta.url))
  const exams = JSON.parse(readFileSync(file, "utf8")) as (Omit<CatalogEvent, "kind" | "slug" | "title"> & { events: Pick<CatalogEvent, "kind" | "slug" | "title">[] })[]
  return exams.flatMap(({ events, ...exam }) => events.map((event) => ({ ...exam, ...event })))
}

async function readPageDates(url: string): Promise<string[]> {
  const { text } = await loadNotice(url)
  return printedDates(withMonthFirstDates(text))
}

/** News sites write "March 29, 2025"; the shared parser expects the day first. */
export function withMonthFirstDates(text: string): string {
  return text.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)([a-z]*)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/gi, "$3 $1$2 $4")
}

/** Keeps a date only when an official page, or two different sites, really print it. */
export async function proveDate(date: string, urls: string[], officialHost: string, readDates: ReadPageDates = readPageDates): Promise<string[]> {
  const proofs: string[] = []
  for (const url of urls) {
    const printed = await readDates(url).catch((): string[] => [])
    if (printed.includes(date)) proofs.push(url)
  }
  const hosts = new Set(proofs.map((url) => new URL(url).hostname.replace(/^www\./, "")))
  const isProven = proofs.some((url) => isOfficialUrl(url, [officialHost])) || hosts.size >= MIN_INDEPENDENT_PAGES
  return isProven ? proofs : []
}

async function provePastDates({ past }: Findings, event: CatalogEvent, today: string): Promise<ProvenDate[]> {
  const host = new URL(event.officialSite).hostname.replace(/^www\./, "")
  const proven: ProvenDate[] = []
  for (const { cycleYear, date, pages: urls } of past) {
    if (date > today) continue
    const sources = await proveDate(date, urls, host)
    if (sources.length) proven.push({ year: cycleYear, releasedOn: new Date(`${date}T00:00:00.000Z`), sources })
  }
  return proven
}

async function proveAnnouncement({ announced }: Findings, event: CatalogEvent): Promise<{ officialDate: Date; officialNoticeUrl: string } | null> {
  const host = new URL(event.officialSite).hostname.replace(/^www\./, "")
  if (!announced || !isOfficialUrl(announced.page, [host])) return null
  const [proof] = await proveDate(announced.date, [announced.page], host)
  return proof ? { officialDate: new Date(`${announced.date}T00:00:00.000Z`), officialNoticeUrl: proof } : null
}

function researchPrompt(event: CatalogEvent, today: string, cycleYear: number): string {
  const { noun } = EVENT_WORDS[event.kind]
  return [
    `TODAY: ${today}`,
    `EVENT: ${event.title}`,
    `WHAT TO FIND: the day the ${noun} ${event.kind === "EXAM" ? "was held (first day)" : "was released"} for the exam cycles ${cycleYear - 6} to ${cycleYear - 1}.`,
    `ORGANISER: ${event.officialSite}`,
    `COMING CYCLE: ${cycleYear}`,
    `MOST IMPORTANT: the date of cycle ${cycleYear - 1}, with pages that print it. Without it nothing can be shown.`,
    "cycleYear is the year in the exam's name, also when the event happened a year earlier or later.",
  ].join("\n")
}

/** Events never researched first, then the ones checked longest ago. */
async function eventsToResearch(limit: number): Promise<CatalogEvent[]> {
  const known = await prisma.examEvent.findMany({ select: { slug: true, updatedAt: true } })
  const lastChecked = new Map(known.map((event) => [event.slug, event.updatedAt.getTime()]))
  return loadCatalog().sort((a, b) => (lastChecked.get(a.slug) ?? 0) - (lastChecked.get(b.slug) ?? 0)).slice(0, limit)
}

async function saveEvent(event: CatalogEvent, proven: ProvenDate[], announcement: Awaited<ReturnType<typeof proveAnnouncement>>, now: Date): Promise<boolean> {
  const category = (await prisma.category.findFirst({ where: { name: { equals: event.category, mode: "insensitive" } } })) ?? (await prisma.category.findFirstOrThrow({ orderBy: { createdAt: "asc" } }))
  const examSlug = slugify(event.exam)
  const exam = await prisma.exam.upsert({ where: { slug: examSlug }, update: {}, create: { name: event.exam, slug: examSlug, categoryId: category.id } })
  const facts = { kind: event.kind, title: event.title, officialSite: event.officialSite }
  const saved = await prisma.examEvent.upsert({
    where: { slug: event.slug },
    update: facts,
    create: { ...facts, slug: event.slug, examId: exam.id, cycleYear: upcomingCycle(proven, now) },
    include: { releases: true },
  })
  const knownYears = new Set(saved.releases.map((release) => release.year))
  const current = saved.releasedAt ? undefined : proven.find((release) => release.year === saved.cycleYear)
  const added = proven.filter((release) => !knownYears.has(release.year) && release.year < saved.cycleYear)
  await prisma.examRelease.createMany({ data: added.map((release) => ({ ...release, eventId: saved.id })), skipDuplicates: true })

  const hasDate = announcement !== null || saved.officialDate !== null || estimateRelease([...saved.releases, ...added], saved.cycleYear) !== null
  const isNewDate = announcement !== null && announcement.officialDate.getTime() !== saved.officialDate?.getTime()
  const changed = current !== undefined || added.length > 0 || isNewDate || hasDate !== saved.published
  await prisma.examEvent.update({ where: { id: saved.id }, data: { ...(announcement ?? {}), ...(current ? { releasedAt: current.releasedOn } : {}), published: hasDate || current !== undefined, ...(changed ? { factsChangedAt: now } : { updatedAt: now }) } })
  return changed
}

export function examDatesTask(limit: number): ShiftTask {
  const now = new Date()
  const today = todayIST(now)
  let events: CatalogEvent[] = []
  const researched: Parameters<typeof saveEvent>[] = []

  const work = async () => {
    const cycleYear = now.getUTCMonth() >= 6 ? now.getUTCFullYear() + 1 : now.getUTCFullYear()
    for (const event of events) {
      try {
        const findings = await askAgent({ agent: "date-researcher", prompt: researchPrompt(event, today, cycleYear), schema: findingsSchema })
        const proven = await provePastDates(findings, event, today)
        const announcement = await proveAnnouncement(findings, event)
        console.log(`${event.slug}: found ${findings.past.length}, proven ${proven.map((release) => release.releasedOn.toISOString().slice(0, 10)).join(", ") || "none"}${announcement ? `, official date ${announcement.officialDate.toISOString().slice(0, 10)}` : ""}`)
        researched.push([event, proven, announcement, now])
      } catch (error) {
        console.error(`${event.slug}: ${error instanceof Error ? error.message : error}`)
        if (error instanceof LlmUnavailableError) return
      }
    }
  }

  const write = async () => {
    const changed = await startNextCycles(now)
    for (const findings of researched) if (await saveEvent(...findings)) changed.push(findings[0].slug)
    return changed.length ? [{ kind: "exam" as const, slugs: changed }] : []
  }

  return { name: "exam dates", read: async () => { events = await eventsToResearch(limit) }, work, write }
}

if (isStartedDirectly(import.meta.url)) void runStandalone(examDatesTask(numberOption("limit", DEFAULT_LIMIT)))
