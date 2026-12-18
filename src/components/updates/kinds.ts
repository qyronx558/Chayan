import { Bell, BookOpen, Briefcase, Building2, CalendarClock, CalendarDays, FileCheck2, GraduationCap, KeyRound, Newspaper, Ticket, type LucideIcon } from "lucide-react"
import type { CalendarEventType } from "@/lib/calendar"
import type { DocKind } from "@/lib/doc-state"

/** Icon and colour of one kind of thing. `tint` is a `data-tint` value from landing.css. */
export interface KindStyle {
  icon: LucideIcon
  tint: string
}

/** The same kind looks the same in lists, on its page, in the calendar and in notifications. */
export const DOC_KIND: Record<DocKind, KindStyle> = {
  result: { icon: FileCheck2, tint: "violet" },
  "admit-card": { icon: Ticket, tint: "green" },
  "answer-key": { icon: KeyRound, tint: "teal" },
  admission: { icon: GraduationCap, tint: "amber" },
  syllabus: { icon: BookOpen, tint: "rose" },
}

export const CALENDAR_KIND: Record<CalendarEventType, KindStyle> = {
  last_date: { icon: CalendarClock, tint: "red" },
  exam: { icon: CalendarDays, tint: "blue" },
  admit_card: DOC_KIND["admit-card"],
  result: DOC_KIND.result,
  admission_begin: DOC_KIND.admission,
  admission_last: DOC_KIND.admission,
}

const NOTIFICATION_KIND: Record<string, KindStyle> = {
  JOB: { icon: Briefcase, tint: "red" },
  PRIVATE_JOB: { icon: Building2, tint: "red" },
  RESULT: DOC_KIND.result,
  ADMIT_CARD: DOC_KIND["admit-card"],
  ANSWER_KEY: DOC_KIND["answer-key"],
  ADMISSION: DOC_KIND.admission,
  SYLLABUS: DOC_KIND.syllabus,
  BLOG: { icon: Newspaper, tint: "blue" },
}

export const notificationKind = (type: string | null): KindStyle => NOTIFICATION_KIND[type ?? ""] ?? { icon: Bell, tint: "blue" }
