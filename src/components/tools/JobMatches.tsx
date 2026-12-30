"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Building2, CalendarClock, CheckCircle2, CircleAlert, FileQuestion, MapPin, TriangleAlert, UserCheck, type LucideIcon } from "lucide-react"
import { Notice } from "@/components/ui/notice"
import { CheckRow, Disclosure, EmptyResult, ToolButton } from "@/components/tools/fields"
import { FindingList, VerdictLabel } from "@/components/tools/verdict"
import type { OpenJobsState } from "@/components/tools/useOpenJobs"
import { daysBetween, formatDay } from "@/lib/tools/age"
import { groupMatches, matchJobs, type JobGroups, type JobMatch, type OpenJob } from "@/lib/tools/match-jobs"
import type { Person } from "@/lib/tools/person"
import { cn } from "@/lib/utils"

const PAGE = 8
const CLOSING_SOON_DAYS = 7

type GroupKey = keyof JobGroups

const GROUPS: { key: GroupKey; title: string; explain: string; icon: LucideIcon; mark?: string }[] = [
  { key: "fits", title: "Fits you", explain: "Your age and qualification match what our listing says.", icon: CheckCircle2, mark: "good" },
  { key: "ageFits", title: "Age fits", explain: "Your age fits. Confirm the other points in the notice.", icon: UserCheck, mark: "info" },
  { key: "check", title: "Check the notice", explain: "The listing leaves a doubt we will not guess about.", icon: TriangleAlert, mark: "warn" },
  { key: "noDetails", title: "No limits listed", explain: "Our listing has no age limit or qualification for these jobs yet. Open the notice to see them.", icon: FileQuestion },
  { key: "no", title: "Does not fit", explain: "Something in the listing rules these out.", icon: CircleAlert, mark: "bad" },
]

function deadlineText(lastDate: string | null, today: string): { text: string; isSoon: boolean } {
  if (!lastDate) return { text: "Last date not listed", isSoon: false }
  const days = daysBetween(today, lastDate)
  if (days === 0) return { text: "Last day today", isSoon: true }
  if (days <= CLOSING_SOON_DAYS) return { text: `${days} ${days === 1 ? "day" : "days"} left`, isSoon: true }
  return { text: `Until ${formatDay(lastDate)}`, isSoon: false }
}

function ListingWords({ job }: { job: OpenJob }) {
  const lines = [
    { label: "Age", text: job.ageText },
    { label: "Qualification", text: job.studyText },
  ].filter((line) => line.text)
  if (lines.length === 0) return null
  return (
    <Disclosure title="What the listing says" className="mt-3 text-sm">
      <dl className="space-y-1.5 pb-1 leading-relaxed text-muted-foreground">
        {lines.map(({ label, text }) => (
          <div key={label}>
            <dt className="inline font-semibold text-foreground">{label}: </dt>
            <dd className="inline break-words">{text}</dd>
          </div>
        ))}
      </dl>
    </Disclosure>
  )
}

function JobCard({ match, today }: { match: JobMatch; today: string }) {
  const { job, findings, verdict, hasNoDetails } = match
  const deadline = deadlineText(job.lastDate, today)
  return (
    <li className="cj-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        {!hasNoDetails && <VerdictLabel verdict={verdict} />}
        <span className={cn("cj-badge gap-1.5", deadline.isSoon && "cj-badge-urgent")}>
          <CalendarClock className="h-3.5 w-3.5" aria-hidden />
          {deadline.text}
        </span>
      </div>
      <h4 className="mt-3 text-[1.0625rem] font-bold leading-snug text-foreground">{job.title}</h4>
      <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Building2 className="h-4 w-4 shrink-0" aria-hidden />
          {job.department}
        </span>
        {job.state && (
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden />
            {job.state.name}
          </span>
        )}
      </p>
      {!hasNoDetails && (
        <div className="mt-4">
          <FindingList findings={findings} />
        </div>
      )}
      <ListingWords job={job} />
      <Link prefetch={false} href={`/apply/${job.slug}`} aria-label={`View job: ${job.title}`} className="cj-btn cj-btn-outline mt-4">
        View job
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </li>
  )
}

function MatchList({ matches, today }: { matches: JobMatch[]; today: string }) {
  const [shown, setShown] = useState(PAGE)
  return (
    <>
      <ul className="grid items-start gap-4 xl:grid-cols-2">
        {matches.slice(0, shown).map((match) => (
          <JobCard key={match.job.slug} match={match} today={today} />
        ))}
      </ul>
      {matches.length > shown && (
        <ToolButton look="outline" className="mt-5 w-full" onClick={() => setShown((count) => count + PAGE * 2)}>
          Show more ({matches.length - shown} left)
        </ToolButton>
      )}
    </>
  )
}

/** The counts double as the choice of list. */
function GroupPicker({ groups, selected, onSelect }: { groups: JobGroups; selected: GroupKey; onSelect: (key: GroupKey) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5" role="group" aria-label="Choose which jobs to show">
      {GROUPS.map(({ key, title, icon: Icon, mark }) => (
        <button key={key} type="button" data-mark={mark} aria-pressed={key === selected} onClick={() => onSelect(key)} className="tool-count">
          <Icon className="h-5 w-5" aria-hidden />
          <strong className="mt-1 text-2xl font-bold leading-tight">{groups[key].length}</strong>
          <span className="text-[0.8125rem] font-semibold text-foreground">{title}</span>
        </button>
      ))}
    </div>
  )
}

export function JobMatches({ state, onRetry, person, today }: { state: OpenJobsState; onRetry: () => void; person: Person; today: string }) {
  const [isOwnStateOnly, setIsOwnStateOnly] = useState(false)
  const [picked, setPicked] = useState<GroupKey | null>(null)
  if (state.status === "loading") {
    return (
      <div className="grid gap-4 xl:grid-cols-2" role="status" aria-label="Loading open jobs">
        {[0, 1, 2, 3].map((card) => (
          <div key={card} className="cj-skel h-44" />
        ))}
      </div>
    )
  }
  if (state.status === "failed") {
    return (
      <Notice tone="alert" title="We couldn't load the open jobs" action={<ToolButton look="outline" onClick={onRetry}>Try again</ToolButton>}>
        Your details are still here.
      </Notice>
    )
  }

  const hidesOtherStates = isOwnStateOnly && person.state !== ""
  const jobs = hidesOtherStates ? state.jobs.filter((job) => job.level === "CENTRAL" || !job.state || job.state.slug === person.state) : state.jobs
  const matches = matchJobs(jobs, person, today)
  if (matches.length === 0) {
    return (
      <EmptyResult title="No open jobs right now">
        New jobs are added every day. Look at the major exams in the meantime.
      </EmptyResult>
    )
  }

  const groups = groupMatches(matches)
  const firstUseful = GROUPS.find(({ key }) => groups[key].length > 0)!.key
  const group = GROUPS.find(({ key }) => key === (picked ?? firstUseful))!
  const found = groups[group.key]
  return (
    <div className="space-y-5">
      <p role="status" className="text-foreground">
        We compared you with <strong className="tabular-nums">{matches.length}</strong> open jobs, soonest last date first.
      </p>
      <GroupPicker groups={groups} selected={group.key} onSelect={setPicked} />
      {person.state && <CheckRow label="Hide jobs from other states" checked={isOwnStateOnly} onChange={setIsOwnStateOnly} />}
      <section aria-label={group.title} className="space-y-4">
        <div>
          <h3 className="text-xl font-bold text-foreground">{group.title}</h3>
          <p className="mt-0.5 text-muted-foreground">{group.explain}</p>
        </div>
        {found.length > 0 ? <MatchList key={`${group.key}-${person.birth}-${person.study}`} matches={found} today={today} /> : <p className="tool-soft px-5 py-8 text-center text-muted-foreground">No jobs in this group for your details.</p>}
      </section>
    </div>
  )
}
