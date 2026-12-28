"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useNow } from "@/hooks/useNow"
import { useSession } from "next-auth/react"
import { ArrowRight, BadgeCheck, CalendarPlus, ChevronDown, ExternalLink, Mail, MapPin, Navigation } from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import { containsHtml } from "@/lib/blog-prose"
import { getDeadline, shortFact, stepify } from "@/lib/job-insights"
import { cleanJobDescription } from "@/lib/private-jobs/description"
import { isGeneralCareersPage } from "@/lib/links/official-links"
import { countryName } from "@/lib/private-jobs/geo"
import { salaryInrHint } from "@/lib/private-jobs/salary"
import { computeTrustScore, formatSalaryRange } from "@/lib/private-jobs-trust"
import { AdSlot } from "@/components/ads/AdSlot"
import { GutterAd } from "@/components/ads/GutterAd"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { AppliedBadge } from "@/components/private/AppliedBadge"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { JOB_PROSE, JOB_TYPE_LABEL, ROUND_ICON_BUTTON, WORK_MODE_LABEL } from "@/components/private/job-list-utils"
import { PrivateApplyLink } from "@/components/private/PrivateApplyLink"
import { MatchScoreBar } from "@/components/private/MatchScoreBar"
import { PrepKit } from "@/components/private/PrepKit"
import { PrivateApplyRail } from "@/components/private/PrivateApplyRail"
import { PrivateTracker } from "@/components/private/PrivateTracker"
import { TrustPill } from "@/components/private/trust"
import { RichTextView } from "@/components/shared/RichTextView"
import { SmartExternalLink } from "@/components/shared/SmartExternalLink"
import { useActiveSection } from "@/components/shared/useActiveSection"

interface Company {
  id: string
  name: string
  slug?: string | null
  logo?: string | null
  website?: string | null
  description?: string | null
  verifiedStatus?: string
  industry?: string | null
  size?: string | null
  hq?: string | null
  responseRate?: number | null
}

export interface PrivateJobDetailData {
  id: string
  title: string
  slug: string
  type: string
  category?: string | null
  description?: string | null
  location?: string | null
  country?: string | null
  city?: string | null
  salary?: string | null
  salaryMin?: number | null
  salaryMax?: number | null
  salaryCurrency?: string | null
  salaryLocalMin?: number | null
  salaryLocalMax?: number | null
  experience?: string | null
  expMin?: number | null
  expMax?: number | null
  qualification?: string | null
  skills?: string[]
  remotePolicy?: string | null
  vacancies?: number | null
  views?: number | null
  trustScore?: number | null
  isFresherFriendly?: boolean
  isWalkIn?: boolean
  walkInVenue?: string | null
  walkInDate?: string | null
  proofUrl?: string | null
  applicationUrl?: string | null
  applicationEmail?: string | null
  lastDate?: string | null
  status: string
  company: Company
  createdAt: string
  updatedAt?: string | null
}

const DAY_MS = 86_400_000
/** Descriptions taller than this are folded behind "Show more". */
const FOLD_HEIGHT = 420

/** "Posted today" / "Posted 5 days ago" / "Posted 3 weeks ago", by calendar day. */
function postedLabel(iso: string, nowMs: number): string | null {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  const n = new Date(nowMs)
  const days = Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / DAY_MS)
  if (days <= 0) return "Posted today"
  if (days === 1) return "Posted yesterday"
  if (days < 14) return `Posted ${days} days ago`
  if (days < 60) return `Posted ${Math.floor(days / 7)} weeks ago`
  return `Posted ${formatDate(iso)}`
}

/** Location text, plus the country when the job is abroad and the text does not say so. */
function placeText(job: PrivateJobDetailData): string {
  const abroad = job.country && job.country !== "IN" ? countryName(job.country) : ""
  const base = job.location || [job.city, abroad].filter(Boolean).join(", ")
  return abroad && base && !base.toLowerCase().includes(abroad.toLowerCase()) ? `${base}, ${abroad}` : base
}

/** Google Calendar link for a walk-in date, or null when there is no valid date. */
function walkInCalendarUrl(job: PrivateJobDetailData): string | null {
  const day = job.walkInDate ? new Date(job.walkInDate) : null
  if (!day || isNaN(day.getTime())) return null
  const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "")
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: `Walk-in: ${job.title} - ${job.company.name}`,
    dates: `${ymd(day)}/${ymd(new Date(day.getTime() + DAY_MS))}`,
    location: job.walkInVenue ?? "",
    details: `Carry resume copies and a photo ID.\n${typeof window !== "undefined" ? window.location.href : ""}`,
  })
  return `https://calendar.google.com/calendar/render?${query.toString()}`
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="cj-card scroll-mt-44 p-5 sm:p-7 lg:scroll-mt-32">
      <h2 className="text-lg font-bold tracking-[-0.015em] text-foreground">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Long employer text: a readable first screen, one click for the rest. Nothing is dropped. */
function Foldable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(() => setOverflowing(el.scrollHeight > FOLD_HEIGHT + 20))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const folded = overflowing && !open
  return (
    <div>
      <div
        ref={ref}
        style={open ? undefined : { maxHeight: FOLD_HEIGHT }}
        className={cn(!open && "overflow-hidden print:!max-h-none", folded && "[mask-image:linear-gradient(to_bottom,black_75%,transparent)] print:[mask-image:none]")}
      >
        {children}
      </div>
      {overflowing && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="cj-btn cj-btn-outline mt-4 print:hidden">
          {open ? "Show less" : "Show full description"}
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      )}
    </div>
  )
}

function Requirement({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-[var(--cj-border)] py-4 first:pt-0 last:border-b-0 last:pb-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 text-foreground", JOB_PROSE)}>{children}</dd>
    </div>
  )
}

/** `builtAt`: when the stored page was built (ms). */
export function PrivateJobDetailContent({ job, builtAt }: { job: PrivateJobDetailData; builtAt: number }) {
  const { data: session } = useSession()
  const now = useNow(builtAt)

  const trackClick = (kind: "APPLY" | "EMAIL") => {
    fetch(`/api/private-jobs/${job.id}/click`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    }).catch(() => {})
  }

  const { company } = job
  const verified = company.verifiedStatus === "VERIFIED"
  const trustScore =
    job.trustScore ??
    computeTrustScore({
      applicationUrl: job.applicationUrl,
      applicationEmail: job.applicationEmail,
      proofUrl: job.proofUrl,
      companyWebsite: company.website,
      companyVerified: verified,
      description: job.description,
    }).score

  const deadline = getDeadline(null, job.lastDate ?? null, job.status, now)
  const closed = deadline.state === "closed"
  const urgent = deadline.state === "urgent"
  const canApply = !closed && Boolean(job.applicationUrl || job.applicationEmail)
  const posted = postedLabel(job.createdAt, now)
  const place = placeText(job)

  // Short values go in the facts grid; long ones move to Requirements. Never both.
  const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.salary, job)
  const salaryFact = shortFact(salary, 30)
  const salaryHint = salaryInrHint(job)
  const expRange = job.expMin !== null && job.expMin !== undefined ? `${job.expMin}–${job.expMax ?? job.expMin} yrs` : null
  const experience = job.experience || expRange
  const expFact = shortFact(experience, 24)
  const facts: { label: string; value: string; note?: string | null; tone?: "muted" | "urgent" }[] = [
    { label: "Salary", value: salaryFact ?? (salary ? "See requirements" : "Not disclosed"), note: salaryFact ? salaryHint : null, tone: salaryFact ? undefined : "muted" },
    ...(expFact ? [{ label: "Experience", value: expFact }] : []),
    { label: "Job type", value: JOB_TYPE_LABEL[job.type] || job.type },
    ...(job.remotePolicy ? [{ label: "Work mode", value: WORK_MODE_LABEL[job.remotePolicy] || job.remotePolicy }] : []),
    ...(job.vacancies ? [{ label: "Openings", value: job.vacancies.toLocaleString("en-IN") }] : []),
    ...(job.lastDate ? [{ label: "Last date", value: formatDate(job.lastDate), note: deadline.label, tone: urgent ? ("urgent" as const) : undefined }] : []),
    ...(job.category ? [{ label: "Category", value: job.category }] : []),
  ]

  const skills = job.skills ?? []
  const longExperience = !expFact && experience ? experience : null
  const longSalary = !salaryFact && salary ? salary : null
  const hasRequirements = Boolean(job.qualification || skills.length || longExperience || longSalary || job.isFresherFriendly)

  const applySteps = stepify(
    [
      job.applicationUrl
        ? isGeneralCareersPage(job.applicationUrl)
          ? `Open the company's careers page and look for "${job.title}".`
          : "Open the application page and complete the form on the company's site."
        : null,
      job.applicationEmail ? `${job.applicationUrl ? "Or email" : "Email"} your resume to ${job.applicationEmail} with "${job.title}" in the subject.` : null,
    ]
      .filter(Boolean)
      .join("\n")
  )

  const sections = [
    { id: "overview", label: "About the role", show: Boolean(job.description) },
    { id: "requirements", label: "Requirements", show: hasRequirements },
    { id: "how-to-apply", label: "How to apply", show: applySteps.length > 0 },
    { id: "company", label: "Company", show: true },
    { id: "prep", label: "Interview prep", show: true },
  ].filter((s) => s.show)
  const active = useActiveSection(sections.map((s) => s.id)) ?? sections[0].id
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })

  const calendarUrl = walkInCalendarUrl(job)
  const mapsUrl = job.walkInVenue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.walkInVenue)}` : null
  const companyFacts = [
    company.industry ? { label: "Industry", value: company.industry } : null,
    company.size ? { label: "Size", value: company.size } : null,
    company.hq ? { label: "Head office", value: company.hq } : null,
    company.responseRate != null ? { label: "Replies to", value: `${company.responseRate}% of applicants` } : null,
  ].filter((x): x is { label: string; value: string } => x !== null)

  return (
    <div className="relative grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <GutterAd />
      <div className="min-w-0 space-y-5">
        <header className="cj-card p-5 sm:p-7">
          <div className="flex items-start gap-4">
            <CompanyLogo name={company.name} logo={company.logo} size={56} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-1.5">
                {company.slug ? (
                  <Link prefetch={false} href={`/companies/${company.slug}`} className="font-semibold text-foreground hover:underline">
                    {company.name}
                  </Link>
                ) : (
                  <span className="font-semibold text-foreground">{company.name}</span>
                )}
                {verified && (
                  <span className="inline-flex items-center gap-1 text-sm text-ap-good">
                    <BadgeCheck className="h-4 w-4" aria-hidden /> Verified employer
                  </span>
                )}
              </p>
              {posted && <p className="text-sm text-muted-foreground">{posted}</p>}
            </div>
            <div className="hidden items-center gap-2 sm:flex lg:hidden print:hidden">
              <BookmarkButton privateJobId={job.id} className={ROUND_ICON_BUTTON} />
            </div>
          </div>

          <h1 className="cj-title mt-5 break-words text-foreground">{job.title}</h1>
          {place && (
            <p className="mt-2 flex items-start gap-1.5 text-muted-foreground">
              <MapPin className="mt-1 h-4 w-4 shrink-0" aria-hidden />
              {place}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className={cn("cj-badge", urgent && "cj-badge-urgent", !closed && !urgent && "cj-badge-good")}>{closed ? "Closed" : urgent ? "Closing soon" : "Open"}</span>
            <button type="button" onClick={() => goTo("trust")} aria-label="See the trust check" className="rounded-full">
              <TrustPill score={trustScore} />
            </button>
            {job.isFresherFriendly && <span className="cj-badge">Freshers welcome</span>}
            {job.isWalkIn && <span className="cj-badge">Walk-in</span>}
            <AppliedBadge jobId={job.id} />
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-[var(--cj-border)] pt-5 sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="cj-small text-muted-foreground">{f.label}</dt>
                <dd className={cn("mt-0.5 break-words font-semibold tabular-nums", f.tone === "muted" ? "text-muted-foreground" : f.tone === "urgent" ? "text-brick" : "text-foreground")}>{f.value}</dd>
                {f.note && <dd className="cj-small text-muted-foreground">{f.note}</dd>}
              </div>
            ))}
          </dl>

          <div className="mt-5 flex items-center gap-2 lg:hidden print:hidden">
            <PrivateTracker privateJobId={job.id} />
            <BookmarkButton privateJobId={job.id} className={cn(ROUND_ICON_BUTTON, "sm:hidden")} />
          </div>
        </header>

        {job.isWalkIn && (job.walkInVenue || job.walkInDate) ? (
          <section aria-labelledby="walkin-title" className="cj-card p-5 sm:p-7">
            <h2 id="walkin-title" className="text-lg font-bold tracking-[-0.015em]">Walk-in interview</h2>
            <p className="mt-2 font-semibold text-foreground">{job.walkInDate ? formatDate(job.walkInDate) : "Date to be confirmed"}</p>
            {job.walkInVenue && <p className="text-muted-foreground">{job.walkInVenue}</p>}
            <p className="mt-1 text-sm text-muted-foreground">Carry resume copies and a photo ID.</p>
            <div className="mt-4 flex flex-wrap gap-2 print:hidden">
              {mapsUrl && (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="cj-btn cj-btn-outline">
                  <Navigation className="h-4 w-4" aria-hidden /> Directions
                </a>
              )}
              {calendarUrl && (
                <a href={calendarUrl} target="_blank" rel="noopener noreferrer" className="cj-btn cj-btn-outline">
                  <CalendarPlus className="h-4 w-4" aria-hidden /> Add to calendar
                </a>
              )}
            </div>
          </section>
        ) : null}

        <MatchScoreBar privateJobId={job.id} />

        {sections.length > 2 && (
          <nav aria-label="Job sections" className="sticky top-28 z-30 -mx-4 bg-background px-4 py-2 print:hidden sm:mx-0 sm:px-0 lg:top-16">
            <ul className="cj-scroll flex gap-2 overflow-x-auto py-1">
              {sections.map((s) => (
                <li key={s.id} className="shrink-0">
                  <button type="button" onClick={() => goTo(s.id)} aria-current={active === s.id ? "true" : undefined} className="cj-chip !h-10">
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {job.description && (
          <Section id="overview" title="About the role">
            <Foldable>
              <div className={JOB_PROSE}>
                <RichTextView html={cleanJobDescription(job.description)} />
              </div>
            </Foldable>
          </Section>
        )}

        <AdSlot position="content" />

        {hasRequirements && (
          <Section id="requirements" title="Requirements">
            <dl>
              {job.qualification && <Requirement label="Qualification"><RichTextView html={job.qualification} /></Requirement>}
              {longExperience && <Requirement label="Experience"><RichTextView html={longExperience} /></Requirement>}
              {longSalary && <Requirement label="Salary"><RichTextView html={longSalary} /></Requirement>}
              {job.isFresherFriendly && <Requirement label="Freshers">Freshers can apply for this role.</Requirement>}
              {skills.length > 0 && (
                <Requirement label="Skills">
                  <span className="flex flex-wrap gap-1.5">
                    {skills.map((s) => (
                      <span key={s} className="cj-badge">{s}</span>
                    ))}
                  </span>
                </Requirement>
              )}
            </dl>
          </Section>
        )}

        {applySteps.length > 0 && (
          <Section id="how-to-apply" title="How to apply">
            <ol className="list-decimal space-y-3 pl-5 text-foreground marker:font-semibold marker:text-muted-foreground">
              {applySteps.map((step, i) => (
                <li key={i} className="break-words pl-1">{step}</li>
              ))}
            </ol>
          </Section>
        )}

        <Section id="company" title={`About ${company.name}`}>
          {company.description ? (
            <div className={JOB_PROSE}>
              {containsHtml(company.description) ? <RichTextView html={company.description} /> : <p className="text-muted-foreground">{company.description}</p>}
            </div>
          ) : (
            <p className="text-muted-foreground">This company has not added a profile yet.</p>
          )}
          {companyFacts.length > 0 && (
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {companyFacts.map((f) => (
                <div key={f.label} className="min-w-0">
                  <dt className="cj-small text-muted-foreground">{f.label}</dt>
                  <dd className="mt-0.5 break-words text-sm font-semibold">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-5 flex flex-wrap gap-2 print:hidden">
            {company.slug && (
              <Link prefetch={false} href={`/companies/${company.slug}`} className="cj-btn cj-btn-outline">
                See all jobs <span className="sr-only">at {company.name}</span>
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
            {company.website && (
              <SmartExternalLink href={company.website} linkTitle={`${company.name} website`} className="cj-btn cj-btn-outline">
                Company website <ExternalLink className="h-4 w-4" aria-hidden />
              </SmartExternalLink>
            )}
          </div>
        </Section>

        <Section id="prep" title="Interview prep">
          <PrepKit
            title={job.title}
            company={company.name}
            description={job.description}
            skills={job.skills}
            category={job.category}
            experience={experience}
            applicationEmail={job.applicationEmail}
            applicantName={session?.user?.name}
          />
        </Section>
      </div>

      <PrivateApplyRail job={job} trustScore={trustScore} deadline={deadline} postedLabel={posted} onApplyClick={trackClick} />

      {/* Phones and tablets: Apply stays within thumb reach. */}
      {canApply && (
        <div className="sticky bottom-0 z-40 -mx-4 border-t border-[var(--cj-border)] bg-background sm:-mx-6 lg:hidden print:hidden">
          <div className="flex items-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{job.title}</p>
              <p className={cn("cj-small truncate", urgent ? "text-brick" : "text-muted-foreground")}>{deadline.label}</p>
            </div>
            {job.applicationUrl ? (
              <PrivateApplyLink slug={job.slug} applicationUrl={job.applicationUrl} onOpen={() => trackClick("APPLY")} />
            ) : (
              <a href={`mailto:${job.applicationEmail}`} onClick={() => trackClick("EMAIL")} className="cj-btn cj-btn-primary">
                <Mail className="h-4 w-4" aria-hidden /> Apply by email
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
