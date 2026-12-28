"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowRight, FileText } from "lucide-react"
import { cleanTitle } from "@/lib/card-helpers"
import { buildDateRows, getDeadline } from "@/lib/job-insights"
import { jobLocationLabel } from "@/lib/locations"
import { ApplicationTracker } from "@/components/jobs/ApplicationTracker"
import type { GovListJob } from "@/components/jobs/GovJobRow"
import { jobFacts } from "@/components/jobs/job-facts"
import { JobSelectionStepper } from "@/components/jobs/JobSelectionStepper"
import { DateList, DetailList, FactGrid, FeeList, JobStatusBadge } from "@/components/jobs/job-ui"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { ROUND_ICON_BUTTON } from "@/components/private/job-list-utils"
import { SmartExternalLink } from "@/components/shared/SmartExternalLink"
import { CardShareButton } from "@/components/ui/card-actions"

function PreviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="text-sm">
      <h3 className="cj-h3 mb-3 text-foreground">{title}</h3>
      {children}
    </section>
  )
}

/** Desktop pane next to the list: can I still apply, am I eligible, what does it cost. */
export function GovJobPreview({ job, nowMs }: { job: GovListJob; nowMs: number }) {
  const href = `/apply/${job.slug}`
  const title = cleanTitle(job.title)
  const deadline = getDeadline(job.startDate, job.lastDate, job.status, nowMs)
  const { facts, eligibility, feeBars } = jobFacts(job, deadline)
  const dates = buildDateRows(job.importantDates, job.startDate, job.lastDate)

  return (
    <aside aria-label={title} className="cj-card sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col overflow-hidden">
      <header className="border-b border-[var(--cj-border)] p-6">
        <div className="flex items-start gap-4">
          <CompanyLogo name={job.department.name} size={52} />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-snug tracking-[-0.02em] text-foreground">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {job.department.name} · {jobLocationLabel(job)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <JobStatusBadge deadline={deadline} />
              <span className="cj-badge">{job.category.name}</span>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {deadline.state === "closed" ? (
            <span className="cj-btn bg-[var(--cj-surface-2)] text-muted-foreground">Applications closed</span>
          ) : job.applyLink || job.officialWebsite ? (
            <Link prefetch={false} href={`${href}/start`} target="_blank" rel="noopener noreferrer" className="cj-btn cj-btn-primary">
              Apply now <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
          <Link prefetch={false} href={href} className="cj-btn cj-btn-outline">
            Full details
          </Link>
          <span className="ml-auto flex items-center gap-2">
            <ApplicationTracker jobId={job.id} variant="pill" />
            <BookmarkButton jobId={job.id} className={ROUND_ICON_BUTTON} />
            <CardShareButton title={title} url={href} text={`Apply for ${title} - ${job.department.name}`} className={ROUND_ICON_BUTTON} />
          </span>
        </div>
      </header>

      <div className="flex-1 space-y-7 overflow-y-auto overscroll-contain p-6">
        {facts.length > 0 && <FactGrid facts={facts} />}
        {dates.length >= 2 && (
          <PreviewSection title="Important dates">
            <DateList rows={dates} nowMs={nowMs} />
          </PreviewSection>
        )}
        {eligibility.length > 0 && (
          <PreviewSection title="Eligibility">
            <DetailList rows={eligibility} />
          </PreviewSection>
        )}
        {feeBars.length >= 2 && (
          <PreviewSection title="Application fee">
            <FeeList bars={feeBars} />
          </PreviewSection>
        )}
        {job.selectionProcess && (
          <PreviewSection title="Selection process">
            <JobSelectionStepper selectionProcess={job.selectionProcess} />
          </PreviewSection>
        )}
        {job.officialNotification && (
          <SmartExternalLink href={job.officialNotification} linkTitle={`${title} - official notification`} className="cj-btn cj-btn-outline">
            <FileText className="h-4 w-4" aria-hidden /> Official notification
          </SmartExternalLink>
        )}
      </div>
    </aside>
  )
}
