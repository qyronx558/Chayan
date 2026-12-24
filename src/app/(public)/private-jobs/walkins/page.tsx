import "@/app/landing.css"
import type { Metadata } from "next"
import { ListingPage } from "@/components/listing/ListingPage"
import { PrivateJobsClient } from "../private-jobs-client"

export const metadata: Metadata = {
  title: "Walk-in Interviews - Private Jobs",
  description: "Walk-in private jobs with venue and date, trust-checked.",
}

// Backstop only: the feed sync (every 6h) revalidates these on demand when data changes.
export const revalidate = 86400

export default function WalkinJobsPage() {
  return (
    <ListingPage kind="private-jobs" heading="Walk-in interviews" filters={{ walkin: "1", sort: "new" }}>
      <PrivateJobsClient preset={{ walkin: "1" }} />
    </ListingPage>
  )
}
