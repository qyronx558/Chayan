"use client"

import Link from "next/link"
import { BadgeCheck, Banknote, Briefcase, MapPin } from "lucide-react"
import { cn } from "@/lib/utils"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { DaysLeftPill } from "@/components/home/landing/shared"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { AppliedBadge } from "@/components/private/AppliedBadge"
import { TrustPill } from "@/components/private/trust"
import { isFresh, JOB_TYPE_LABEL, jobPlace, postedAgo, salaryText, WORK_MODE_LABEL, type ListJob } from "@/components/private/job-list-utils"

/**
 * One job in the private-jobs list. Every row puts the same facts in the same
 * place (who, what, where, pay, trust) so the list can be scanned, not read.
 */
export function PrivateJobRow({
  job,
  selected,
  onSelect,
  nowMs,
}: {
  job: ListJob
  selected?: boolean
  /** Desktop split view: select instead of navigating (plain left click only). */
  onSelect?: (job: ListJob) => boolean
  nowMs: number
}) {
  const mode = job.remotePolicy && job.remotePolicy !== "ONSITE" ? WORK_MODE_LABEL[job.remotePolicy] : null
  const place = [jobPlace(job), mode].filter((v, i, all) => v && all.indexOf(v) === i).join(" · ")
  const pay = salaryText(job)
  const skills = job.skills ?? []

  return (
    <article className={cn("cj-card relative p-4 transition-colors sm:p-5", selected ? "!border-foreground" : "hover:border-[var(--cj-border-strong)]")}>
      <div className="flex gap-3.5">
        <CompanyLogo name={job.company.name} logo={job.company.logo} />
        <div className="min-w-0 flex-1">
          <h2 className="cj-h3 pr-10 text-foreground">
            <Link prefetch={false}
              href={`/private-jobs/${job.slug}`}
              aria-current={selected ? "true" : undefined}
              onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                if (onSelect?.(job)) e.preventDefault()
              }}
              className="line-clamp-2 outline-none after:absolute after:inset-0 after:rounded-[16px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-[var(--color-focus)]"
            >
              {job.title}
            </Link>
          </h2>
          <p className="mt-0.5 flex items-center gap-1 pr-10 text-sm text-muted-foreground">
            <span className="truncate">{job.company.name}</span>
            {job.company.verifiedStatus === "VERIFIED" && <BadgeCheck className="h-4 w-4 shrink-0 text-ap-good" aria-label="Verified employer" role="img" />}
            <span aria-hidden>·</span>
            <span className={cn("shrink-0", isFresh(job.createdAt, nowMs) && "font-semibold text-foreground")}>{postedAgo(job.createdAt, nowMs)}</span>
          </p>
        </div>
      </div>

      <ul className="mt-3.5 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-foreground">
        {place && (
          <li className="flex min-w-0 items-center gap-1.5">
            <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{place}</span>
          </li>
        )}
        <li className={cn("flex items-center gap-1.5 tabular-nums", !pay && "text-muted-foreground")}>
          <Banknote className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          {pay ?? "Pay not disclosed"}
        </li>
        {job.experience && (
          <li className="flex items-center gap-1.5">
            <Briefcase className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            {job.experience}
          </li>
        )}
      </ul>

      {skills.length > 0 && (
        <p className="cj-small mt-2 truncate text-muted-foreground">
          {skills.slice(0, 4).join(", ")}
          {skills.length > 4 ? ` and ${skills.length - 4} more` : ""}
        </p>
      )}

      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
        <AppliedBadge jobId={job.id} />
        <TrustPill score={job.trustScore} />
        <span className="cj-badge">{JOB_TYPE_LABEL[job.type] ?? job.type}</span>
        {job.isFresherFriendly && <span className="cj-badge">Freshers welcome</span>}
        {job.isWalkIn && <span className="cj-badge">Walk-in</span>}
        <DaysLeftPill date={job.lastDate} />
      </div>

      {/* Above the stretched link so it stays clickable. */}
      <div className="absolute right-2.5 top-2.5 z-10">
        <BookmarkButton privateJobId={job.id} variant="ghost" className="!h-11 !w-11 !rounded-full !border-0 !bg-transparent" />
      </div>
    </article>
  )
}

export function PrivateJobRowSkeleton() {
  return (
    <div className="cj-card p-4 sm:p-5" aria-hidden>
      <div className="flex gap-3.5">
        <div className="cj-skel h-11 w-11 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="cj-skel h-4 w-3/4" />
          <div className="cj-skel h-3 w-1/3" />
        </div>
      </div>
      <div className="cj-skel mt-4 h-3 w-2/3" />
      <div className="mt-4 flex gap-1.5">
        <div className="cj-skel h-6 w-20 !rounded-full" />
        <div className="cj-skel h-6 w-20 !rounded-full" />
      </div>
    </div>
  )
}
