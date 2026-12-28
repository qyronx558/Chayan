"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { cleanTitle } from "@/lib/card-helpers"
import { cn } from "@/lib/utils"
import { AccountSection } from "@/components/account/ui"
import { JOB_SIDES, type JobSide } from "@/components/account/sides"
import { bySoonest, nextDateText, nextGovernmentDate, nextPrivateDate, type GovernmentApplication, type NextDate, type PrivateApplication } from "@/components/account/applications"
import { statusInfo } from "@/components/jobs/ApplicationTracker"
import { PRIVATE_STATUSES } from "@/components/private/PrivateTracker"
import { CompanyLogo } from "@/components/private/CompanyLogo"

const SHOWN = 3
const URGENT_DAYS = 3

interface Row {
  id: string
  href: string
  title: string
  from: string
  status: string
  next: NextDate | null
  logo?: ReactNode
}

function governmentRows(items: GovernmentApplication[]): Row[] {
  const now = Date.now()
  return bySoonest(items, (a) => nextGovernmentDate(a, now)).map((a) => ({
    id: a.id,
    href: a.href,
    title: cleanTitle(a.content.title),
    from: a.content.department,
    status: statusInfo(a.status)?.label ?? a.status,
    next: nextGovernmentDate(a, now),
  }))
}

function privateRows(items: PrivateApplication[]): Row[] {
  const now = Date.now()
  return bySoonest(items, (a) => nextPrivateDate(a, now)).map((a) => ({
    id: a.id,
    href: a.href,
    title: cleanTitle(a.job.title),
    from: a.job.company,
    status: PRIVATE_STATUSES.find((s) => s.value === a.status)?.label ?? a.status,
    next: nextPrivateDate(a, now),
    logo: <CompanyLogo name={a.job.company} logo={a.job.companyLogo} size={40} />,
  }))
}

/** What is coming up in one kind of job search: the next dates, soonest first. */
export function JobActivity({ side }: { side: JobSide }) {
  const { label, applications, jobs, browse } = JOB_SIDES[side]
  const [rows, setRows] = useState<Row[] | "failed" | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`/api${applications}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return
        if (!json.success || !Array.isArray(json.data)) setRows("failed")
        else setRows(side === "government" ? governmentRows(json.data) : privateRows(json.data))
      })
      .catch(() => !cancelled && setRows("failed"))
    return () => {
      cancelled = true
    }
  }, [applications, side])

  const total = Array.isArray(rows) ? rows.length : 0
  return (
    <AccountSection
      side={side}
      title={`${label} jobs`}
      text={rows === null ? "Loading" : rows === "failed" ? undefined : total === 0 ? "Nothing tracked yet" : `${total} tracked`}
      action={
        total > 0 && (
          <Link prefetch={false} href={applications} className="cj-link min-h-11">
            See all
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        )
      }
    >
      {rows === null ? (
        <div className="space-y-3" aria-hidden>
          <div className="cj-skel h-12" />
          <div className="cj-skel h-12" />
        </div>
      ) : rows === "failed" ? (
        <p className="text-muted-foreground">Could not load your applications. Please reload the page.</p>
      ) : total === 0 ? (
        <Link prefetch={false} href={jobs} className="cj-btn cj-btn-outline w-full sm:w-auto">
          {browse}
        </Link>
      ) : (
        <ul className="-mx-3 -mb-2">
          {rows.slice(0, SHOWN).map((row) => (
            <li key={row.id}>
              <Link prefetch={false} href={row.href} className="cj-row flex items-center gap-3 px-3 py-2.5">
                {row.logo}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 font-semibold text-foreground">{row.title}</span>
                  <span className={cn("block text-sm", !row.next && "truncate", row.next && row.next.daysLeft <= URGENT_DAYS ? "font-medium text-brick" : "text-muted-foreground")}>
                    {row.next ? nextDateText(row.next) : row.from}
                  </span>
                </span>
                <span className="cj-badge shrink-0">{row.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AccountSection>
  )
}
