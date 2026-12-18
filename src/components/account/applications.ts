import type { TrackerStatus } from "@/components/jobs/ApplicationTracker"
import type { PrivateStatus } from "@/components/private/PrivateTracker"
import { formatDate } from "@/lib/utils"

/** One row of `/api/applications`. */
export interface GovernmentApplication {
  id: string
  type: "job" | "admission"
  status: TrackerStatus
  appliedAt: string | null
  deadline: string | null
  nextUpcoming: string | null
  content: { id: string; title: string; slug: string; department: string; location: string | null }
  href: string
}

/** One row of `/api/private-applications`. */
export interface PrivateApplication {
  id: string
  status: PrivateStatus
  interviewAt: string | null
  appliedAt: string | null
  notes: string | null
  updatedAt: string
  job: { id: string; title: string; slug: string; company: string; companyLogo: string | null; location: string | null; lastDate: string | null }
  href: string
}

export interface NextDate {
  label: string
  date: string
  daysLeft: number
}

const DAY = 86400000

function upcoming(label: string, date: string | null, now: number): NextDate | null {
  if (!date) return null
  const left = new Date(date).getTime() - now
  // A date without a time means the whole day still counts.
  return left > -DAY ? { label, date, daysLeft: Math.max(0, Math.ceil(left / DAY)) } : null
}

/** The date this candidate has to act on next, or null when nothing is coming up. */
export function nextGovernmentDate(app: GovernmentApplication, now: number): NextDate | null {
  const apply = upcoming("Apply by", app.deadline, now)
  const exam = upcoming("Next date", app.nextUpcoming, now)
  return app.status === "interested" ? (apply ?? exam) : exam
}

export function nextPrivateDate(app: PrivateApplication, now: number): NextDate | null {
  return upcoming("Interview", app.interviewAt, now) ?? (app.status === "saved" ? upcoming("Apply by", app.job.lastDate, now) : null)
}

export function nextDateText({ label, date, daysLeft }: NextDate): string {
  const when = daysLeft === 0 ? "today" : daysLeft === 1 ? "tomorrow" : `${daysLeft} days left`
  return `${label} ${formatDate(date, "d MMM yyyy")}, ${when}`
}

/** Soonest date first; the rest keep the order the server sent. */
export function bySoonest<T>(items: T[], next: (item: T) => NextDate | null): T[] {
  const time = (item: T) => {
    const found = next(item)
    return found ? new Date(found.date).getTime() : Number.MAX_SAFE_INTEGER
  }
  return [...items].sort((a, b) => time(a) - time(b))
}
