"use client"

import Link from "next/link"
import { SectionHeader } from "@/components/home/landing/shared"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { JOB_TYPE_LABEL, jobPlace } from "@/components/private/job-list-utils"
import { LiveDaysLeft } from "@/components/shared/DaysLeft"

interface RelatedJob {
  id: string
  title: string
  slug: string
  type: string
  location: string | null
  country: string | null
  city: string | null
  lastDate: string | null
  company: { name: string; logo: string | null }
}

export function RelatedPrivateJobs({ title, jobs }: { title: string; jobs: RelatedJob[] }) {
  if (jobs.length === 0) return null
  return (
    <section className="mt-14">
      <SectionHeader title={title} href="/private-jobs" linkLabel="See all" />
      <ul className="grid gap-3 sm:grid-cols-2">
        {jobs.map((job) => (
          <li key={job.id} className="min-w-0">
            <Link prefetch={false} href={`/private-jobs/${job.slug}`} className="cj-card cj-card-link flex h-full items-start gap-3.5 p-4">
              <CompanyLogo name={job.company.name} logo={job.company.logo} />
              <span className="min-w-0 flex-1">
                <span className="cj-h3 line-clamp-2 text-foreground">{job.title}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {[job.company.name, jobPlace(job), JOB_TYPE_LABEL[job.type] ?? job.type].filter(Boolean).join(" · ")}
                </span>
              </span>
              <LiveDaysLeft date={job.lastDate} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
