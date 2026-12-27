import type { CalendarEvent, CalendarEventType } from "@/lib/calendar"
import { prisma } from "@/lib/prisma"
import { EVENT_WORDS, examStage, type ExamEventKindName } from "./stage"

const CALENDAR_TYPE: Partial<Record<ExamEventKindName, CalendarEventType>> = { EXAM: "exam", ADMIT_CARD: "admit_card", RESULT: "result" }

/** Exam events that fall between the dates; an estimate is always labelled "Expected". */
export async function examCalendarEvents(start: Date, end: Date): Promise<CalendarEvent[]> {
  const events = await prisma.examEvent.findMany({ where: { published: true }, include: { exam: { select: { name: true } }, releases: { select: { year: true, releasedOn: true } } }, take: 500 })
  return events.flatMap((event) => {
    const type = CALENDAR_TYPE[event.kind]
    const stage = examStage(event, new Date())
    const date = stage.kind === "expected" ? stage.range.from : stage.kind === "announced" ? stage.on : null
    if (!type || !date || date < start || date >= end) return []
    const { noun } = EVENT_WORDS[event.kind]
    const label = stage.kind === "expected" ? `Expected ${noun}` : `Official ${noun} date`
    return [{ date: date.toISOString(), type, label, title: `${event.title} ${event.cycleYear}${stage.kind === "expected" ? " (expected)" : ""}`, department: event.exam.name, href: `/exams/${event.slug}` }]
  })
}
