import "@/app/landing.css"
import type { Metadata } from "next"
import { ListingPage } from "@/components/listing/ListingPage"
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
    <ListingPage kind="jobs" heading="Government jobs" intro="Central, state and district vacancies in one list." filters={{ sort: "latest" }}>
      <JobsClient />
    </ListingPage>
  )
}
