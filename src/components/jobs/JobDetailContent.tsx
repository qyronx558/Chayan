"use client"

import { type ReactNode } from "react"
import Link from "next/link"
import { useNow } from "@/hooks/useNow"
import { ClipboardList, MapPin } from "lucide-react"
import { cn } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"
import { containsHtml, stripHtmlToText } from "@/lib/blog-prose"
import type { JourneyStage } from "@/lib/doc-journey"
import { buildDateRows, getDeadline, stepify } from "@/lib/job-insights"
import { parseVacancyRows } from "@/lib/jobs/vacancies"
import { resolveApplyAction, type ApplyMode } from "@/lib/links/apply-action"
import { importantLinkRows, parseOfficialLinks } from "@/lib/links/official-links"
import { districtPagePath, statePagePath } from "@/lib/locations"
import { AdSlot } from "@/components/ads/AdSlot"
import { GutterAd } from "@/components/ads/GutterAd"
import { ApplicationTracker } from "@/components/jobs/ApplicationTracker"
import { ApplyButton } from "@/components/jobs/ApplyButton"
import { JobApplyRail } from "@/components/jobs/JobApplyRail"
import { JobDocumentsChecklist } from "@/components/jobs/JobDocumentsChecklist"
import { jobFacts } from "@/components/jobs/job-facts"
import { JobJourney } from "@/components/jobs/JobJourney"
import { JobSelectionStepper } from "@/components/jobs/JobSelectionStepper"
import { JobUpdates, type JobUpdateEntry } from "@/components/jobs/JobUpdates"
import { VacancyTable } from "@/components/jobs/VacancyTable"
import { DateList, DetailList, FactGrid, FeeList, JobStatusBadge } from "@/components/jobs/job-ui"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { JOB_PROSE, ROUND_ICON_BUTTON } from "@/components/private/job-list-utils"
import { FollowButton } from "@/components/push/FollowButton"
import { DetailSection, DetailSectionNav } from "@/components/shared/DetailSection"
import { ImportantLinks } from "@/components/shared/ImportantLinks"
import { RichTextView } from "@/components/shared/RichTextView"

interface JobDetailContentProps {
  jobId: string
  title: string
  department: string
  departmentId: string
  category: { id: string; name: string }
  jobLevel?: "CENTRAL" | "STATE" | "DISTRICT"
  state: { id: string; name: string; slug?: string } | null
  district?: { id: string; name: string; slug?: string } | null
  status: string
  advertisementNo: string | null
  totalVacancies: number | null
  salary: string | null
  location: string | null
  ageLimit: string | null
  ageRelaxation: string | null
  education: string | null
  selectionProcess: string | null
  applicationFee: string | null
  importantDates: Record<string, string> | null
  documentsRequired: string | null
  howToApply: string | null
  officialNotification: string | null
  officialWebsite: string | null
  applyLink: string | null
  applyMode: ApplyMode | null
  applicationEmail: string | null
  /** Stored JSON, read with parseOfficialLinks. */
  officialLinks: unknown
  /** Stored JSON, read with parseVacancyRows. */
  vacancyDetails: unknown
  updates: JobUpdateEntry[]
  /** When the stored page was built (ms). */
  builtAt: number
  experience: string | null
  startDate: string | null
  lastDate: string | null
  slug: string
  updatedAt?: string | null
  viewsTotal?: number | null
  journey?: JourneyStage[] | null
  /** Original overview written for this page (never copied from the notice). */
  summary?: string | null
}

function Chip({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link prefetch={false} href={href} className="cj-chip">
      {children}
    </Link>
  )
}

function HowToApply({ text }: { text: string }) {
  if (containsHtml(text)) {
    return (
      <div className={JOB_PROSE}>
        <RichTextView html={text} />
      </div>
    )
  }
  const steps = stepify(text)
  if (steps.length <= 1) return <p className="whitespace-pre-line break-words text-foreground">{text}</p>
  return (
    <ol className="list-decimal space-y-3 pl-5 text-foreground marker:font-semibold marker:text-muted-foreground">
      {steps.map((step, i) => (
        <li key={i} className="whitespace-pre-line break-words pl-1">
          {step}
        </li>
      ))}
    </ol>
  )
}

export function JobDetailContent({
  jobId,
  title: rawTitle,
  department,
  departmentId,
  category,
  jobLevel,
  state,
  district = null,
  status,
  advertisementNo,
  totalVacancies,
  salary,
  location,
  ageLimit,
  ageRelaxation,
  education,
  selectionProcess,
  applicationFee,
  importantDates,
  documentsRequired,
  howToApply,
  officialNotification,
  officialWebsite,
  applyLink,
  applyMode,
  applicationEmail,
  officialLinks,
  vacancyDetails,
  updates,
  builtAt,
  experience,
  startDate,
  lastDate,
  slug,
  updatedAt = null,
  viewsTotal = null,
  journey = null,
  summary = null,
}: JobDetailContentProps) {
  const now = useNow(builtAt)

  const title = cleanTitle(rawTitle)
  const deadline = getDeadline(startDate, lastDate, status, now)
  const urgent = deadline.state === "urgent"
  const links = parseOfficialLinks(officialLinks)
  const applyAction = resolveApplyAction({ applyMode, applyLink, applicationEmail, officialWebsite, officialLinks: links }, deadline.state)
  const onlineUrl = applyAction?.kind === "online" ? applyAction.url : null
  const linkRows = importantLinkRows(links, { apply: onlineUrl, notification: officialNotification, website: officialWebsite })
  const vacancies = parseVacancyRows(vacancyDetails)

  const { facts, eligibility, feeBars, feeNeedsSection } = jobFacts(
    { totalVacancies, salary, ageLimit, ageRelaxation, education, experience, applicationFee, lastDate },
    deadline
  )
  const dateRows = buildDateRows(importantDates, startDate, lastDate)
  const showDates = dateRows.length >= 2
  const isWalkIn = applyMode === "WALK_IN"
  const showHowToApply = Boolean(howToApply) || isWalkIn

  const sections = [
    { id: "dates", label: "Dates", show: showDates },
    { id: "vacancies", label: "Vacancies", show: vacancies.length > 0 },
    { id: "eligibility", label: "Eligibility", show: eligibility.length > 0 },
    { id: "fee", label: "Fee", show: feeNeedsSection },
    { id: "selection", label: "Selection", show: Boolean(selectionProcess) },
    { id: "documents", label: "Documents", show: Boolean(documentsRequired) },
    { id: "how-to-apply", label: "How to apply", show: showHowToApply },
    { id: "links", label: "Links", show: linkRows.length > 0 },
    { id: "journey", label: "Progress", show: Boolean(journey) },
    { id: "updates", label: "Updates", show: updates.length > 0 },
  ].filter((s) => s.show)

  const advt = advertisementNo ? (/^\s*(advt|advertisement)/i.test(advertisementNo) ? advertisementNo : `Advt. ${advertisementNo}`) : null

  return (
    <div className="relative grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <GutterAd />
      <div className="min-w-0 space-y-5">
        <header className="cj-card p-5 sm:p-7">
          <div className="flex items-start gap-4">
            <CompanyLogo name={department} size={56} />
            <div className="min-w-0 flex-1">
              <Link prefetch={false} href={`/jobs?departmentId=${departmentId}`} className="font-semibold text-foreground hover:underline">
                {department}
              </Link>
              {advt && <p className="break-words text-sm text-muted-foreground">{advt}</p>}
            </div>
            <JobStatusBadge deadline={deadline} />
          </div>

          <h1 className="cj-title mt-5 break-words text-foreground">{title}</h1>
          {location && (
            <p className="mt-2 flex items-start gap-1.5 text-muted-foreground">
              <MapPin className="mt-1 h-4 w-4 shrink-0" aria-hidden />
              {location}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Chip href={`/jobs?categoryId=${category.id}`}>{category.name}</Chip>
            {jobLevel === "CENTRAL" ? (
              <Chip href="/jobs?level=central">All India</Chip>
            ) : state ? (
              <Chip href={state.slug ? statePagePath(state.slug) : `/jobs?stateId=${state.id}`}>{state.name}</Chip>
            ) : null}
            {jobLevel === "DISTRICT" && district?.slug && state?.slug ? <Chip href={districtPagePath(state.slug, district.slug)}>{district.name} district</Chip> : null}
          </div>

          {summary && <p className="mt-5 text-foreground">{summary}</p>}

          {facts.length > 0 && <FactGrid facts={facts} className="mt-6 border-t border-[var(--cj-border)] pt-5" />}

          {/* Phones and tablets: on desktop these sit in the side rail. */}
          <div className="mt-5 flex flex-wrap items-center gap-2 lg:hidden print:hidden">
            <FollowButton kind="job" id={jobId} title={title} path={`/apply/${slug}`} />
            <ApplicationTracker jobId={jobId} variant="pill" />
            <BookmarkButton jobId={jobId} className={ROUND_ICON_BUTTON} />
          </div>
        </header>

        <DetailSectionNav label="Job sections" sections={sections} />

        {showDates && (
          <DetailSection id="dates" title="Important dates">
            <DateList rows={dateRows} nowMs={now} />
          </DetailSection>
        )}

        {vacancies.length > 0 && (
          <DetailSection id="vacancies" title="Vacancy details">
            <VacancyTable rows={vacancies} />
          </DetailSection>
        )}

        {eligibility.length > 0 && (
          <DetailSection id="eligibility" title="Eligibility">
            <DetailList rows={eligibility} />
          </DetailSection>
        )}

        {sections.length > 0 && <AdSlot position="content" />}

        {feeNeedsSection && (
          <DetailSection id="fee" title="Application fee">
            {feeBars.length >= 2 && <FeeList bars={feeBars} />}
            {/* The full text, unless the amounts above already say everything. */}
            {(feeBars.length < 2 || stripHtmlToText(applicationFee).length > 160) && (
              <div className={cn(JOB_PROSE, feeBars.length >= 2 && "mt-5")}>
                <RichTextView html={applicationFee} />
              </div>
            )}
          </DetailSection>
        )}

        {selectionProcess && (
          <DetailSection id="selection" title="Selection process">
            <JobSelectionStepper selectionProcess={selectionProcess} />
          </DetailSection>
        )}

        {documentsRequired && (
          <DetailSection id="documents" title="Documents required">
            <JobDocumentsChecklist key={jobId} jobId={jobId} documentsRequired={documentsRequired} />
          </DetailSection>
        )}

        {showHowToApply && (
          <DetailSection id="how-to-apply" title="How to apply">
            {howToApply ? <HowToApply text={howToApply} /> : <p>Attend the walk-in interview at the venue, date and time given in the official notification.</p>}
          </DetailSection>
        )}

        {linkRows.length > 0 && (
          <DetailSection id="links" title="Important links">
            <ImportantLinks rows={linkRows} />
          </DetailSection>
        )}

        {journey && (
          <DetailSection id="journey" title="Recruitment progress">
            <JobJourney stages={journey} />
          </DetailSection>
        )}

        {updates.length > 0 && (
          <DetailSection id="updates" title="Updates to this job">
            <JobUpdates updates={updates} />
          </DetailSection>
        )}

        {facts.length === 0 && sections.length === 0 && (
          <div className="cj-card flex items-start gap-3.5 p-5 text-muted-foreground">
            <ClipboardList className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <p>The details of this vacancy are not published here yet. Please read the official notification.</p>
          </div>
        )}
      </div>

      <JobApplyRail
        jobId={jobId}
        slug={slug}
        title={title}
        department={department}
        officialNotification={officialNotification}
        officialWebsite={officialWebsite}
        applyAction={applyAction}
        deadline={deadline}
        lastDate={lastDate}
        updatedAt={updatedAt}
        viewsTotal={viewsTotal}
      />

      {/* Phones and tablets: Apply stays within thumb reach. */}
      {applyAction && (
        <div className="sticky bottom-0 z-40 -mx-4 border-t border-[var(--cj-border)] bg-background sm:-mx-6 lg:hidden print:hidden">
          <div className="flex items-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{title}</p>
              <p className={cn("cj-small truncate", urgent ? "text-brick" : "text-muted-foreground")}>{deadline.label}</p>
            </div>
            <ApplyButton action={applyAction} slug={slug} title={title} opensLabel={deadline.label} />
          </div>
        </div>
      )}
    </div>
  )
}
