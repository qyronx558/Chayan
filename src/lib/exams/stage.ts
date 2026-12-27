import { endOfIndianDay } from "@/lib/dates"
import { formatDate } from "@/lib/utils"
import { estimateRelease, type ExpectedRange, type PastRelease } from "./estimate"

export type ExamEventKindName = "NOTIFICATION" | "ADMIT_CARD" | "EXAM" | "ANSWER_KEY" | "RESULT"

export const EVENT_WORDS: Record<ExamEventKindName, { noun: string; done: string }> = {
  NOTIFICATION: { noun: "notification", done: "Notification is out" },
  ADMIT_CARD: { noun: "admit card", done: "Admit card is out" },
  EXAM: { noun: "exam", done: "Exam has taken place" },
  ANSWER_KEY: { noun: "answer key", done: "Answer key is out" },
  RESULT: { noun: "result", done: "Result is out" },
}

export type ExamStage =
  | { kind: "released"; on: Date; url: string | null }
  | { kind: "announced"; on: Date; noticeUrl: string | null }
  | { kind: "expected"; range: ExpectedRange }
  | { kind: "late"; range: ExpectedRange }
  | { kind: "unknown" }

export interface ExamEventFacts {
  kind: ExamEventKindName
  cycleYear: number
  officialDate: Date | null
  officialNoticeUrl: string | null
  releasedAt: Date | null
  releaseUrl: string | null
  releases: PastRelease[]
}

/** Only an official release makes an event "out"; an official date always beats our estimate. */
export function examStage(event: ExamEventFacts, now: Date): ExamStage {
  if (event.releasedAt) return { kind: "released", on: event.releasedAt, url: event.releaseUrl }
  if (event.officialDate) return { kind: "announced", on: event.officialDate, noticeUrl: event.officialNoticeUrl }
  const range = estimateRelease(event.releases, event.cycleYear)
  if (!range) return { kind: "unknown" }
  return endOfIndianDay(range.to) < now ? { kind: "late", range } : { kind: "expected", range }
}

export function formatRange({ from, to }: ExpectedRange): string {
  return `${formatDate(from)} to ${formatDate(to)}`
}

/** The headline of the page. An estimate always says "expected". */
export function stageHeadline(stage: ExamStage, kind: ExamEventKindName): string {
  switch (stage.kind) {
    case "released":
      return EVENT_WORDS[kind].done
    case "announced":
      return `Official date: ${formatDate(stage.on)}`
    case "expected":
      return `Expected: ${formatRange(stage.range)}`
    case "late":
      return "Not released yet"
    case "unknown":
      return "Date not announced"
  }
}
