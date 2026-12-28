"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Building2, Landmark, MapPin } from "lucide-react"
import { cleanTitle, filterValidItems, getOrgAlias } from "@/lib/card-helpers"
import { formatSalaryRange } from "@/lib/private-jobs-trust"
import type { HomePrivateJob } from "@/components/home/HomePrivateJobRow"
import { DaysLeftPill, EmptyRow, RowSkeleton, SectionHeader, useFeed } from "./shared"

interface GovJob {
  id: string
  title: string
  slug: string
  org: string
  posts: number | null
  lastDate: string | null
}

const toGovJob = (raw: Record<string, unknown>): GovJob => ({
  id: raw.id as string,
  title: raw.title as string,
  slug: raw.slug as string,
  org: getOrgAlias((raw.department as { name?: string })?.name ?? ""),
  posts: (raw.totalVacancies as number) ?? null,
  lastDate: (raw.lastDate as string) ?? null,
})

const toPrivateJob = (raw: Record<string, unknown>) => raw as unknown as HomePrivateJob

const PRIVATE_FILTERS = [
  { key: "all", label: "All", query: "", href: "/private-jobs" },
  { key: "remote", label: "Remote", query: "&remote=REMOTE", href: "/private-jobs/remote" },
  { key: "fresher", label: "Freshers", query: "&fresher=1", href: "/private-jobs/freshers" },
  { key: "walkin", label: "Walk-ins", query: "&walkin=1", href: "/private-jobs/walkins" },
  { key: "internship", label: "Internships", query: "&type=INTERNSHIP", href: "/private-jobs?type=INTERNSHIP" },
] as const

function PanelHeader({ icon: Icon, title, href }: { icon: typeof Landmark; title: string; href: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--cj-border)] px-5 py-4">
      <h3 className="cj-h3 flex items-center gap-2.5 text-foreground">
        <span className="cj-tile h-8 w-8 rounded-[10px]">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        {title}
      </h3>
      <Link prefetch={false} href={href} className="cj-link group">
        View all
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </div>
  )
}

function GovJobs() {
  const jobs = useFeed("/api/jobs?limit=6&status=ACTIVE", toGovJob)
  const list = jobs ? filterValidItems(jobs).slice(0, 6) : null

  return (
    <div className="cj-card flex min-w-0 flex-col">
      <PanelHeader icon={Landmark} title="Government jobs" href="/jobs" />
      <div className="flex-1 p-2">
        {list === null ? (
          <RowSkeleton count={6} />
        ) : list.length === 0 ? (
          <EmptyRow text="No open government jobs right now." href="/jobs" linkLabel="See all government jobs" />
        ) : (
          <ul>
            {list.map((job) => (
              <li key={job.id}>
                <Link prefetch={false} href={`/apply/${job.slug}`} className="cj-row flex items-center gap-3 px-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-foreground">{cleanTitle(job.title)}</span>
                    <span className="cj-small mt-0.5 block truncate text-muted-foreground">
                      {job.org}
                      {job.posts ? ` · ${job.posts.toLocaleString("en-IN")} posts` : ""}
                    </span>
                  </span>
                  <DaysLeftPill date={job.lastDate} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function PrivateFeed({ filter }: { filter: (typeof PRIVATE_FILTERS)[number] }) {
  const jobs = useFeed(`/api/private-jobs?limit=6&status=ACTIVE${filter.query}`, toPrivateJob)
  const list = jobs ? filterValidItems(jobs).slice(0, 6) : null

  if (list === null) return <RowSkeleton count={6} />
  if (list.length === 0) {
    return <EmptyRow text={`No ${filter.key === "all" ? "" : filter.label.toLowerCase() + " "}openings right now.`} href="/private-jobs" linkLabel="See all private jobs" />
  }
  return (
    <ul>
      {list.map((job) => {
        const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.salary, {
          salaryCurrency: job.salaryCurrency,
          salaryLocalMin: job.salaryLocalMin,
          salaryLocalMax: job.salaryLocalMax,
        })
        const where = job.location || (job.remotePolicy === "REMOTE" ? "Remote" : null)
        return (
          <li key={job.id}>
            <Link prefetch={false} href={`/private-jobs/${job.slug}`} className="cj-row flex items-center gap-3 px-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{cleanTitle(job.title)}</span>
                <span className="cj-small mt-0.5 flex min-w-0 items-center gap-1 text-muted-foreground">
                  <span className="truncate">{job.company.name}</span>
                  {where && (
                    <>
                      <span aria-hidden>·</span>
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{where}</span>
                    </>
                  )}
                </span>
              </span>
              {salary && <span className="cj-badge max-sm:hidden">{salary}</span>}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function PrivateJobs() {
  const [key, setKey] = useState<(typeof PRIVATE_FILTERS)[number]["key"]>("all")
  const filter = PRIVATE_FILTERS.find((f) => f.key === key) ?? PRIVATE_FILTERS[0]

  return (
    <div className="cj-card flex min-w-0 flex-col">
      <PanelHeader icon={Building2} title="Private jobs" href={filter.href} />
      <div className="cj-scroll flex gap-2 overflow-x-auto px-5 pt-4" role="tablist" aria-label="Filter private jobs">
        {PRIVATE_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={f.key === key}
            onClick={() => setKey(f.key)}
            className="cj-chip h-8"
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="flex-1 p-2">
        <PrivateFeed key={filter.key} filter={filter} />
      </div>
    </div>
  )
}

export function Jobs() {
  return (
    <section className="cj-section pt-0 sm:pt-0" aria-label="Latest jobs">
      <div className="cj-container">
        <SectionHeader title="Latest jobs" subtitle="New openings, with the last date to apply." />
        <div className="grid gap-5 lg:grid-cols-2">
          <GovJobs />
          <PrivateJobs />
        </div>
      </div>
    </section>
  )
}
