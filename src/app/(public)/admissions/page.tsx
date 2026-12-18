import { Suspense } from "react"
import type { Metadata } from "next"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { UpdateListingFallback } from "@/components/updates/UpdateListing"
import { renderVersion } from "@/lib/data-version"
import { AdmissionsClient } from "./admissions-client"
import "@/app/landing.css"

export const metadata: Metadata = {
  title: "Admissions",
  description: "Latest government admission notifications. Check admission dates, application fees, and download admission PDFs for various government courses and programs.",
  alternates: { canonical: `${process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com"}/admissions` },
  twitter: { card: "summary_large_image", title: "Admissions | ChayanJobs", description: "Latest government admission notifications and dates." },
}

export const revalidate = 86400

export default function AdmissionsPage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <Suspense fallback={<UpdateListingFallback title="Admissions" />}>
        <AdmissionsClient />
      </Suspense>
    </DataVersionProvider>
  )
}
