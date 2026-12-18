"use client"

import { useSession } from "next-auth/react"
import Link from "next/link"
import { cleanTitle } from "@/lib/card-helpers"
import { unmarkApplied, useAppliedJobs } from "@/lib/private-jobs/applied-store"
import { fetchList } from "@/hooks/useAccountList"
import { ApplicationBoard, SideTabs, type BoardRow } from "@/components/account/ApplicationBoard"
import { bySoonest, nextDateText, nextPrivateDate, type PrivateApplication } from "@/components/account/applications"
import { JOB_SIDES } from "@/components/account/sides"
import { AccountSkeleton } from "@/components/account/ui"
import { ListMessage } from "@/components/listing/ListMessage"
import { appliedOn } from "@/components/private/AppliedBadge"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { PRIVATE_STATUSES, type PrivateStatus } from "@/components/private/PrivateTracker"

const loadApplications = () => fetchList<PrivateApplication>("/api/private-applications")

function toRow(app: PrivateApplication): BoardRow {
  const next = nextPrivateDate(app, Date.now())
  return {
    id: app.id,
    href: app.href,
    title: cleanTitle(app.job.title),
    from: app.job.company,
    tile: <CompanyLogo name={app.job.company} logo={app.job.companyLogo} size={56} />,
    next: next ? { text: nextDateText(next), daysLeft: next.daysLeft } : undefined,
    facts: [app.job.location, app.appliedAt && `Applied ${appliedOn(app.appliedAt)}`].filter((f): f is string => !!f),
    notes: app.notes,
  }
}

const move = (app: PrivateApplication, status: PrivateStatus) =>
  fetch("/api/private-applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ privateJobId: app.job.id, status }) })

async function remove(app: PrivateApplication): Promise<Response> {
  const res = await fetch(`/api/private-applications?privateJobId=${encodeURIComponent(app.job.id)}`, { method: "DELETE" })
  // This device remembers it too, and would bring it back at the next sign-in.
  if (res.ok) unmarkApplied(app.job.id, { server: false })
  return res
}

export default function PrivateApplicationsPage() {
  const { status } = useSession()

  if (status === "unauthenticated") return <DeviceApplications />
  return (
    <>
      <h1 className="cj-title text-foreground">My applications</h1>
      <SideTabs current="private" />
      <div className="mt-5">
        {status === "authenticated" ? (
          <ApplicationBoard
            side="private"
            load={loadApplications}
            statuses={PRIVATE_STATUSES}
            toRow={toRow}
            order={(items) => bySoonest(items, (a) => nextPrivateDate(a, Date.now()))}
            onMove={move}
            onRemove={remove}
            emptyText="Private jobs you apply to are added here by themselves."
          />
        ) : (
          <AccountSkeleton />
        )}
      </div>
    </>
  )
}

/** Signed out: the private jobs applied to from this device. */
function DeviceApplications() {
  const applied = useAppliedJobs()
  const list = [...applied.entries()].filter(([, e]) => e.slug).sort((a, b) => b[1].at.localeCompare(a[1].at))

  return (
    <>
      <h1 className="cj-title text-foreground">My applications</h1>
      <p className="mt-1 text-muted-foreground">Private jobs you applied to on this device.</p>
      <div className="cj-card mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
        <p className="min-w-0 flex-1 basis-52 text-foreground">Sign in to see them on every device and track interviews.</p>
        <Link href="/login?callbackUrl=/private-applications" className="cj-btn cj-btn-primary">
          Sign in
        </Link>
      </div>
      <div className="mt-4">
        {list.length === 0 ? (
          <ListMessage icon={JOB_SIDES.private.icon} title="No applications yet" text="Private jobs you apply to are added here by themselves.">
            <Link href={JOB_SIDES.private.jobs} className="cj-btn cj-btn-outline">
              {JOB_SIDES.private.browse}
            </Link>
          </ListMessage>
        ) : (
          <ul className="space-y-3">
            {list.map(([id, e]) => (
              <li key={id}>
                <Link href={`/private-jobs/${e.slug}`} className="cj-card cj-card-link flex items-center gap-4 p-4 sm:p-5">
                  <CompanyLogo name={e.company || "Private job"} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-semibold text-foreground">{e.title || "Private job"}</span>
                    <span className="block truncate text-sm text-muted-foreground">{e.company}</span>
                  </span>
                  <span className="cj-badge cj-badge-good shrink-0">Applied {appliedOn(e.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
