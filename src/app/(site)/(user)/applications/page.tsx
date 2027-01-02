"use client"

import { useEffect } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { cleanTitle } from "@/lib/card-helpers"
import { formatDate } from "@/lib/utils"
import { fetchList } from "@/hooks/useAccountList"
import { ApplicationBoard, SideTabs, type BoardRow } from "@/components/account/ApplicationBoard"
import { bySoonest, nextDateText, nextGovernmentDate, type GovernmentApplication } from "@/components/account/applications"
import { JOB_SIDES } from "@/components/account/sides"
import { AccountSkeleton } from "@/components/account/ui"
import { TRACKER_STATUSES, type TrackerStatus } from "@/components/jobs/ApplicationTracker"
import { DOC_KIND } from "@/components/updates/kinds"
import { KindTile } from "@/components/updates/KindTile"

const loadApplications = () => fetchList<GovernmentApplication>("/api/applications")

function toRow(app: GovernmentApplication): BoardRow {
  const next = nextGovernmentDate(app, Date.now())
  const facts = [app.type === "admission" && "Admission", app.content.location, app.appliedAt && `Applied ${formatDate(app.appliedAt)}`]
  if (!next && app.status === "interested" && app.deadline) facts.push(`Closed ${formatDate(app.deadline)}`)
  return {
    id: app.id,
    href: app.href,
    title: cleanTitle(app.content.title),
    from: app.content.department,
    tile: <KindTile kind={app.type === "admission" ? DOC_KIND.admission : JOB_SIDES.government} date={next?.date} />,
    next: next ? { text: nextDateText(next), daysLeft: next.daysLeft } : undefined,
    facts: facts.filter((f): f is string => !!f),
  }
}

const move = (app: GovernmentApplication, status: TrackerStatus) =>
  fetch("/api/applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: app.content.id, type: app.type, status }) })

const remove = (app: GovernmentApplication) => fetch(`/api/applications?jobId=${encodeURIComponent(app.content.id)}`, { method: "DELETE" })

export default function ApplicationsPage() {
  const { status } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login?callbackUrl=/applications")
  }, [status, router])

  return (
    <>
      <h1 className="cj-title text-foreground">My applications</h1>
      <SideTabs current="government" />
      <div className="mt-5">
        {status === "authenticated" ? (
          <ApplicationBoard
            side="government"
            load={loadApplications}
            statuses={TRACKER_STATUSES}
            toRow={toRow}
            order={(items) => bySoonest(items, (a) => nextGovernmentDate(a, Date.now()))}
            onMove={move}
            onRemove={remove}
            emptyText="Press Track on a job or admission to follow its dates here."
          />
        ) : (
          <AccountSkeleton />
        )}
      </div>
    </>
  )
}
