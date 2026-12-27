import type { IngestPost } from "@/lib/ingest/schema"
import type { OfficialLink } from "@/lib/links/official-links"
import { parseOfficialLinks } from "@/lib/links/official-links"
import { formatDate } from "@/lib/utils"

export interface PublishedJob {
  status: string
  startDate: Date | null
  lastDate: Date | null
  totalVacancies: number | null
  applyLink: string | null
  officialLinks: unknown
}

export interface JobChange {
  changes: Record<string, unknown>
  /** One plain sentence for the public history of the job. */
  summary: string
}

const isoDay = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null
const asDate = (day: string) => new Date(`${day}T00:00:00.000Z`)

/** What an extension or correction changes on the published job; null when it changes nothing we show. */
export function planJobChange(job: PublishedJob, extraction: IngestPost["extraction"], noticeUrl: string, today: string): JobChange | null {
  const changes: Record<string, unknown> = {}
  const sentences: string[] = []
  const { lastDate, totalVacancies, applyLink, noticeType } = extraction
  const currentLastDate = isoDay(job.lastDate)

  const movesBack = noticeType === "extension" && lastDate !== null && currentLastDate !== null && lastDate < currentLastDate
  if (lastDate && lastDate !== currentLastDate && !movesBack) {
    changes.lastDate = asDate(lastDate)
    if (job.status === "EXPIRED" && lastDate >= today) changes.status = "ACTIVE"
    sentences.push(`Last date changed${currentLastDate ? ` from ${formatDate(currentLastDate)}` : ""} to ${formatDate(lastDate)}.`)
  }
  if (totalVacancies && totalVacancies !== job.totalVacancies) {
    changes.totalVacancies = totalVacancies
    sentences.push(`Vacancies changed${job.totalVacancies ? ` from ${job.totalVacancies}` : ""} to ${totalVacancies}.`)
  }
  if (applyLink && !job.applyLink) {
    changes.applyLink = applyLink
    sentences.push("Link to the application form added.")
  }
  if (!sentences.length) return null
  return { changes: { ...changes, officialLinks: withCorrigendum(job.officialLinks, noticeUrl) }, summary: sentences.join(" ") }
}

function withCorrigendum(stored: unknown, noticeUrl: string): OfficialLink[] {
  const links = parseOfficialLinks(stored)
  if (links.some((link) => link.url === noticeUrl)) return links
  return [...links, { role: "corrigendum", label: "", url: noticeUrl }]
}
