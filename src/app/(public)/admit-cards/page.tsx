import { Suspense } from "react"
import type { Metadata } from "next"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { UpdateListingFallback } from "@/components/updates/UpdateListing"
import { renderVersion } from "@/lib/data-version"
import { AdmitCardsClient } from "./admit-cards-client"
import "@/app/landing.css"

export const metadata: Metadata = {
  title: "Admit Cards",
  description: "Download admit cards for upcoming government exams. Get hall tickets for various government job examinations across India.",
  alternates: { canonical: `${process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com"}/admit-cards` },
  twitter: { card: "summary_large_image", title: "Admit Cards | ChayanJobs", description: "Download admit cards for upcoming government exams." },
}

export const revalidate = 86400

export default function AdmitCardsPage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <Suspense fallback={<UpdateListingFallback title="Admit cards" />}>
        <AdmitCardsClient />
      </Suspense>
    </DataVersionProvider>
  )
}
