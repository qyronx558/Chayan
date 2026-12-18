import "@/app/landing.css"
import { Suspense } from "react"
import type { Metadata } from "next"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { renderVersion } from "@/lib/data-version"
import { PrivateJobsClient } from "../private-jobs-client"

export const metadata: Metadata = {
  title: "Fresher Private Jobs - 0-2 Years, Internships",
  description: "Fresher-friendly private jobs and internships with prep kits and resume match.",
}

// Backstop only: the feed sync (every 6h) revalidates these on demand when data changes.
export const revalidate = 86400

export default function FresherJobsPage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <Suspense fallback={<div className="cj-home"><p className="cj-container py-10 text-muted-foreground">Loading fresher jobs</p></div>}>
        <PrivateJobsClient preset={{ fresher: "1" }} />
      </Suspense>
    </DataVersionProvider>
  )
}
