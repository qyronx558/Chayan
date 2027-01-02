import type { Metadata } from "next"
import { ListingPage } from "@/components/listing/ListingPage"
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
    <ListingPage kind="admissions" heading="Admissions" filters={{ sort: "latest" }}>
      <AdmissionsClient />
    </ListingPage>
  )
}
