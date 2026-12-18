import "@/app/landing.css"
import { Suspense } from "react"
import type { Metadata } from "next"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { renderVersion } from "@/lib/data-version"
import { PrivateJobsClient } from "../private-jobs-client"

export const metadata: Metadata = {
  title: "Remote Private Jobs - Work From Home",
  description: "Remote and hybrid private jobs with trust scores, salary ranges and one-click tracking.",
}

// Backstop only: the feed sync (every 6h) revalidates these on demand when data changes.
export const revalidate = 86400

export default function RemoteJobsPage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <Suspense fallback={<div className="cj-home"><p className="cj-container py-10 text-muted-foreground">Loading remote jobs</p></div>}>
        <PrivateJobsClient preset={{ remote: "REMOTE" }} />
      </Suspense>
    </DataVersionProvider>
  )
}
