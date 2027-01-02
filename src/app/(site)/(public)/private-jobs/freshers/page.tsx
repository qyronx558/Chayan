import "@/app/landing.css"
import type { Metadata } from "next"
import { ListingPage } from "@/components/listing/ListingPage"
import { PrivateJobsClient } from "../private-jobs-client"

export const metadata: Metadata = {
  title: "Fresher Private Jobs - 0-2 Years, Internships",
  description: "Fresher-friendly private jobs and internships with prep kits and resume match.",
}

// Backstop only: the feed sync (every 6h) revalidates these on demand when data changes.
export const revalidate = 86400

export default function FresherJobsPage() {
  return (
    <ListingPage kind="private-jobs" heading="Private jobs for freshers" filters={{ fresher: "1", sort: "new" }}>
      <PrivateJobsClient preset={{ fresher: "1" }} />
    </ListingPage>
  )
}
