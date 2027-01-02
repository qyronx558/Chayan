import "@/app/landing.css"
import type { Metadata } from "next"
import { ListingPage } from "@/components/listing/ListingPage"
import { PrivateJobsClient } from "../private-jobs-client"

export const metadata: Metadata = {
  title: "Remote Private Jobs - Work From Home",
  description: "Remote and hybrid private jobs with trust scores, salary ranges and one-click tracking.",
}

// Backstop only: the feed sync (every 6h) revalidates these on demand when data changes.
export const revalidate = 86400

export default function RemoteJobsPage() {
  return (
    <ListingPage kind="private-jobs" heading="Remote private jobs" filters={{ remote: "REMOTE", sort: "new" }}>
      <PrivateJobsClient preset={{ remote: "REMOTE" }} />
    </ListingPage>
  )
}
