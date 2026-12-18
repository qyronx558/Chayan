import "@/app/landing.css"
import { Suspense } from "react"
import type { Metadata } from "next"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { renderVersion } from "@/lib/data-version"
import { PrivateJobsClient } from "../private-jobs-client"

export const metadata: Metadata = {
  title: "Walk-in Interviews - Private Jobs",
  description: "Walk-in private jobs with venue and date, trust-checked.",
}

// Backstop only: the feed sync (every 6h) revalidates these on demand when data changes.
export const revalidate = 86400

export default function WalkinJobsPage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <Suspense fallback={<div className="cj-home"><p className="cj-container py-10 text-muted-foreground">Loading walk-in jobs</p></div>}>
        <PrivateJobsClient preset={{ walkin: "1" }} />
      </Suspense>
    </DataVersionProvider>
  )
}
