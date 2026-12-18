import "@/app/landing.css"
import { Suspense } from "react"
import type { Metadata } from "next"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { renderVersion } from "@/lib/data-version"
import { JobsClient } from "./jobs-client"

export const metadata: Metadata = {
  title: "Latest Government Jobs",
  description: "Browse latest government job notifications across India. Filter by category, department, state, and status to find your dream government job.",
  alternates: { canonical: `${process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com"}/jobs` },
  twitter: { card: "summary_large_image", title: "Latest Government Jobs | ChayanJobs", description: "Browse latest government job notifications across India." },
}

export const revalidate = 86400

export default function JobsPage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <Suspense fallback={<div className="cj-home"><p className="cj-container py-10 text-muted-foreground">Loading jobs</p></div>}>
        <JobsClient />
      </Suspense>
    </DataVersionProvider>
  )
}
