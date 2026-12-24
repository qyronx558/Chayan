import type { Metadata } from "next"
import { ListingPage } from "@/components/listing/ListingPage"
import { ResultsClient } from "./results-client"
import "@/app/landing.css"

export const metadata: Metadata = {
  title: "Exam Results",
  description: "Check latest government exam results. Download PDF result notifications for various government job exams across India.",
  alternates: { canonical: `${process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com"}/results` },
  twitter: { card: "summary_large_image", title: "Exam Results | ChayanJobs", description: "Check latest government exam results across India." },
}

export const revalidate = 86400

export default function ResultsPage() {
  return (
    <ListingPage kind="results" heading="Results" filters={{ sort: "latest" }}>
      <ResultsClient />
    </ListingPage>
  )
}
