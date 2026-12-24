import type { Metadata } from "next"
import { ListingPage } from "@/components/listing/ListingPage"
import { SyllabusClient } from "./syllabus-client"
import "@/app/landing.css"

export const metadata: Metadata = {
  title: "Syllabus",
  description: "Download syllabus for government exams. Get detailed subject-wise syllabus for various government job examinations across India.",
  alternates: { canonical: `${process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com"}/syllabus` },
  twitter: { card: "summary_large_image", title: "Syllabus | ChayanJobs", description: "Download subject-wise syllabus for government exams." },
}

export const revalidate = 86400

export default function SyllabusPage() {
  return (
    <ListingPage kind="syllabus" heading="Syllabus" filters={{ sort: "latest" }}>
      <SyllabusClient />
    </ListingPage>
  )
}
