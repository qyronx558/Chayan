import { Suspense } from "react"
import type { Metadata } from "next"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { UpdateListingFallback } from "@/components/updates/UpdateListing"
import { renderVersion } from "@/lib/data-version"
import { AnswerKeysClient } from "./answer-keys-client"
import "@/app/landing.css"

export const metadata: Metadata = {
  title: "Answer Keys",
  description: "Download answer keys for government exams. Check your answers with official answer keys for various government job examinations.",
  alternates: { canonical: `${process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com"}/answer-keys` },
  twitter: { card: "summary_large_image", title: "Answer Keys | ChayanJobs", description: "Download answer keys for government exams across India." },
}

export const revalidate = 86400

export default function AnswerKeysPage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <Suspense fallback={<UpdateListingFallback title="Answer keys" />}>
        <AnswerKeysClient />
      </Suspense>
    </DataVersionProvider>
  )
}
