"use client"

import Link from "next/link"
import { Banknote, CalendarClock, MapPin, Users } from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"
import { getDeadline, shortFact } from "@/lib/job-insights"
import { jobLocationLabel } from "@/lib/locations"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { CardShareButton } from "@/components/ui/card-actions"
import { ApplicationTracker } from "@/components/jobs/ApplicationTracker"
import { JobStatusBadge } from "@/components/jobs/job-ui"
import type { JobText } from "@/components/jobs/job-facts"
import { CompanyLogo } from "@/components/private/CompanyLogo"

interface NamedRef {
  id: string
  name: string
  slug: string
}

/** A government job as the list API returns it. */
export interface GovListJob extends JobText {
  id: string
  title: string
  slug: string
  department: NamedRef
  category: NamedRef
  jobLevel?: "CENTRAL" | "STATE" | "DISTRICT"
  state: NamedRef | null
  district?: NamedRef | null
  location: string | null
  startDate: string | null
  status: "ACTIVE" | "EXPIRED" | "UPCOMING"
  selectionProcess: string | null
  importantDates?: Record<string, string> | null
  officialNotification: string | null
  officialWebsite: string | null
  applyLink: string | null
}

/**
 * One job in a government job list. The same facts sit in the same place on
 * every row (who, how many posts, last date, where) so the list can be scanned.
 */
export function GovJobRow({
  job,
  selected,
  onSelect,
  nowMs,
  compact,
}: {
  job: GovListJob
  selected?: boolean
  /** Desktop split view: select instead of navigating (plain left click only). */
  onSelect?: (job: GovListJob) => boolean
  nowMs: number
  /** The preview beside the list already offers track and share. */
  compact?: boolean
}) {
  const title = cleanTitle(job.title)
  const href = `/apply/${job.slug}`
  const pay = shortFact(job.salary, 40)

  return (
    <article className={cn("cj-card relative flex h-full flex-col p-4 transition-colors sm:p-5", selected ? "!border-foreground" : "hover:border-[var(--cj-border-strong)]")}>
      <div className="flex gap-3.5">
        <CompanyLogo name={job.department.name} />
        <div className="min-w-0 flex-1 pr-10">
          <h2 className="cj-h3 text-foreground">
            <Link prefetch={false}
              href={href}
              aria-current={selected ? "true" : undefined}
              onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                if (onSelect?.(job)) e.preventDefault()
              }}
              className="line-clamp-2 outline-none after:absolute after:inset-0 after:rounded-[16px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-[var(--color-focus)]"
            >
              {title}
            </Link>
          </h2>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">{job.department.name}</p>
        </div>
      </div>

      <ul className="mt-3.5 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-foreground">
        <li className={cn("flex items-center gap-1.5 tabular-nums", job.totalVacancies ? "font-semibold" : "text-muted-foreground")}>
          <Users className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          {job.totalVacancies ? `${job.totalVacancies.toLocaleString("en-IN")} ${job.totalVacancies === 1 ? "post" : "posts"}` : "Posts not given"}
        </li>
        {job.lastDate && (
          <li className="flex items-center gap-1.5 tabular-nums">
            <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="sr-only">Last date</span>
            {formatDate(job.lastDate)}
          </li>
        )}
        <li className="flex min-w-0 items-center gap-1.5">
          <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{jobLocationLabel(job)}</span>
        </li>
        {pay && (
          <li className="flex min-w-0 items-center gap-1.5">
            <Banknote className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{pay}</span>
          </li>
        )}
      </ul>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3.5">
        <JobStatusBadge deadline={getDeadline(job.startDate, job.lastDate, job.status, nowMs)} />
        <span className="cj-badge">{job.category.name}</span>
        {!compact && (
          // Above the stretched link so it stays clickable.
          <span className="relative z-10 -mr-2 ml-auto flex items-center sm:-mr-2.5">
            <ApplicationTracker jobId={job.id} variant="pill" className="!gap-1.5 !px-3" />
            <CardShareButton
              title={title}
              url={href}
              text={`Apply for ${title} - ${job.department.name}`}
              className="!h-11 !w-11 !rounded-full !border-0 !bg-transparent"
            />
          </span>
        )}
      </div>

      <div className="absolute right-2.5 top-2.5 z-10">
        <BookmarkButton jobId={job.id} variant="ghost" className="!h-11 !w-11 !rounded-full !border-0 !bg-transparent" />
      </div>
    </article>
  )
}
