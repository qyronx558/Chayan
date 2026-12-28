"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, BadgeCheck, CalendarClock, ChevronDown, ExternalLink, Mail } from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { CardShareButton } from "@/components/ui/card-actions"
import { PrivateTracker } from "@/components/private/PrivateTracker"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { PrivateApplyLink } from "@/components/private/PrivateApplyLink"
import { AppliedBadge } from "@/components/private/AppliedBadge"
import { TrustPanel } from "@/components/private/trust"
import { RichTextView } from "@/components/shared/RichTextView"
import { containsHtml } from "@/lib/blog-prose"
import { getDeadline } from "@/lib/job-insights"
import { cleanJobDescription } from "@/lib/private-jobs/description"
import { htmlToText } from "@/lib/private-jobs/html-text"
import { salaryInrHint } from "@/lib/private-jobs/salary"
import { JOB_PROSE, JOB_TYPE_LABEL, jobPlace, postedAgo, ROUND_ICON_BUTTON, salaryText, WORK_MODE_LABEL, type ListJob } from "@/components/private/job-list-utils"

const LONG_DESCRIPTION = 900

function Fact({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="cj-small text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 break-words text-sm font-semibold tabular-nums", muted ? "text-muted-foreground" : "text-foreground")}>{value}</dd>
    </div>
  )
}

/**
 * Desktop detail pane next to the list: the facts that decide (pay, place,
 * experience), the trust check, then the description.
 */
export function PrivateJobPreview({ job, nowMs }: { job: ListJob; nowMs: number }) {
  const [expanded, setExpanded] = useState(false)
  const href = `/private-jobs/${job.slug}`
  const pay = salaryText(job)
  const payInr = salaryInrHint(job)
  const deadline = getDeadline(null, job.lastDate, job.status, nowMs)
  const description = cleanJobDescription(job.description)?.trim() || ""
  const isHtml = containsHtml(description)
  const long = (isHtml ? htmlToText(description) : description).length > LONG_DESCRIPTION

  return (
    <aside aria-label={`${job.title} at ${job.company.name}`} className="cj-card sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col overflow-hidden">
      <header className="border-b border-[var(--cj-border)] p-6">
        <div className="flex items-start gap-4">
          <CompanyLogo name={job.company.name} logo={job.company.logo} size={52} />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-snug tracking-[-0.02em] text-foreground">{job.title}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
              {job.company.slug ? (
                <Link prefetch={false} href={`/companies/${job.company.slug}`} className="font-medium text-foreground hover:underline">
                  {job.company.name}
                </Link>
              ) : (
                <span className="font-medium text-foreground">{job.company.name}</span>
              )}
              {job.company.verifiedStatus === "VERIFIED" && <BadgeCheck className="h-4 w-4 shrink-0 text-ap-good" aria-label="Verified employer" role="img" />}
              <span>Posted {postedAgo(job.createdAt, nowMs).toLowerCase()}</span>
            </p>
            <AppliedBadge jobId={job.id} className="mt-2" />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {deadline.state === "closed" ? (
            <span className="cj-btn bg-[var(--cj-surface-2)] text-muted-foreground">Applications closed</span>
          ) : job.applicationUrl ? (
            <PrivateApplyLink slug={job.slug} applicationUrl={job.applicationUrl} />
          ) : job.applicationEmail ? (
            <a href={`mailto:${job.applicationEmail}`} className="cj-btn cj-btn-primary">
              <Mail className="h-4 w-4" aria-hidden /> Apply by email
            </a>
          ) : null}
          <Link prefetch={false} href={href} className="cj-btn cj-btn-outline">
            Full details
          </Link>
          <span className="ml-auto flex items-center gap-2">
            <PrivateTracker privateJobId={job.id} />
            <BookmarkButton privateJobId={job.id} className={ROUND_ICON_BUTTON} />
            <CardShareButton title={job.title} url={href} className={ROUND_ICON_BUTTON} />
          </span>
        </div>
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-6">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
          <Fact label="Salary" value={pay ? (payInr ? `${pay} (${payInr})` : pay) : "Not disclosed"} muted={!pay} />
          <Fact label="Location" value={jobPlace(job, { full: true }) ?? (job.remotePolicy === "REMOTE" ? "Remote" : "Not given")} />
          <Fact label="Experience" value={job.experience ?? "Not given"} muted={!job.experience} />
          <Fact label="Job type" value={JOB_TYPE_LABEL[job.type] ?? job.type} />
          {job.remotePolicy ? <Fact label="Work mode" value={WORK_MODE_LABEL[job.remotePolicy] ?? job.remotePolicy} /> : null}
          {job.vacancies ? <Fact label="Openings" value={job.vacancies.toLocaleString("en-IN")} /> : null}
          {job.category ? <Fact label="Category" value={job.category} /> : null}
        </dl>

        {job.lastDate && deadline.state !== "closed" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarClock className="h-4 w-4" aria-hidden /> Apply by <span className="font-semibold text-foreground">{formatDate(job.lastDate)}</span>
          </p>
        )}

        <div className="rounded-[14px] border border-[var(--cj-border)] p-4">
          <TrustPanel job={job} company={job.company.name} />
        </div>

        {(job.skills?.length ?? 0) > 0 && (
          <section>
            <h3 className="cj-h3">Skills</h3>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {job.skills!.map((s) => (
                <li key={s} className="cj-badge">{s}</li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="cj-h3">About the role</h3>
          {description ? (
            <>
              <div className={cn("mt-2", JOB_PROSE, !expanded && long && "max-h-80 overflow-hidden [mask-image:linear-gradient(to_bottom,black_75%,transparent)]")}>
                <RichTextView html={description} />
              </div>
              {long && (
                <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)} className="cj-link mt-2 min-h-9">
                  {expanded ? "Show less" : "Show more"}
                  <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} aria-hidden />
                </button>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              The company has not added a description.
              {job.proofUrl && (
                <a href={job.proofUrl} target="_blank" rel="noopener noreferrer nofollow" className="cj-link ml-1.5">
                  See the original posting <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
            </p>
          )}
        </section>
      </div>
    </aside>
  )
}
