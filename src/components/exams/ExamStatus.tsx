"use client"

import { ArrowUpRight, CalendarDays } from "lucide-react"
import { useNow } from "@/hooks/useNow"
import { EVENT_WORDS, examStage, formatRange, stageHeadline, type ExamEventFacts, type ExamStage } from "@/lib/exams/stage"
import { cn, formatDate } from "@/lib/utils"

type Serialized = Omit<ExamEventFacts, "officialDate" | "releasedAt" | "releases"> & {
  officialDate: string | null
  releasedAt: string | null
  releases: { year: number; releasedOn: string }[]
}

interface Props {
  event: Serialized
  officialSite: string
  /** When the stored page was built (ms). */
  builtAt: number
}

const PILL: Record<ExamStage["kind"], string> = {
  released: "Out now",
  announced: "Official date",
  expected: "Expected",
  late: "Awaited",
  unknown: "Awaited",
}

const DAY_MS = 86_400_000

/** What is known about the date right now, and the one address to open. */
export function ExamStatus({ event, officialSite, builtAt }: Props) {
  const now = useNow(builtAt)
  const stage = examStage(toFacts(event), new Date(now))
  const target = stage.kind === "released" && stage.url ? stage.url : officialSite
  return (
    <div className="mt-6 border-t border-[var(--cj-border)] pt-5" aria-live="polite">
      <span className={cn("cj-badge", stage.kind === "released" && "cj-badge-good")}>{PILL[stage.kind]}</span>
      <p className="mt-3 flex items-start gap-3 text-xl font-bold text-foreground">
        <CalendarDays className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        {stageHeadline(stage, event.kind)}
      </p>
      <p className="mt-2 text-muted-foreground">{explain(stage, event, now)}</p>
      <a href={target} target="_blank" rel="noopener noreferrer" className={cn("cj-btn mt-5 w-full sm:w-auto", stage.kind === "released" ? "cj-btn-primary" : "cj-btn-outline")}>
        {stage.kind === "released" ? `Open ${EVENT_WORDS[event.kind].noun}` : "Official website"} <ArrowUpRight className="h-4 w-4" aria-hidden />
      </a>
    </div>
  )
}

function explain(stage: ExamStage, event: Serialized, now: number): string {
  const { noun } = EVENT_WORDS[event.kind]
  switch (stage.kind) {
    case "released":
      return `Released on ${formatDate(stage.on)}.`
    case "announced":
      return "This date was announced by the organiser."
    case "expected":
      return `Our estimate from the real dates of the last ${stage.range.years} years${countdown(stage.range.from, now)}. The organiser has not announced a date.`
    case "late":
      return `The usual dates (${formatRange(stage.range)}) have passed. The ${noun} is not out and no official date is known.`
    case "unknown":
      return "The organiser has not announced a date, and past dates give no reliable pattern."
  }
}

function countdown(from: Date, now: number): string {
  const days = Math.ceil((from.getTime() - now) / DAY_MS)
  return days > 1 ? `, about ${days} days from now` : ""
}

function toFacts(event: Serialized): ExamEventFacts {
  const date = (value: string | null) => (value ? new Date(value) : null)
  return {
    ...event,
    officialDate: date(event.officialDate),
    releasedAt: date(event.releasedAt),
    releases: event.releases.map(({ year, releasedOn }) => ({ year, releasedOn: new Date(releasedOn) })),
  }
}
