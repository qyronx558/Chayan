import type { Metadata } from "next"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { ToolGroups } from "@/components/tools/ToolList"
import "@/app/landing.css"
import "@/components/tools/tools.css"

export const metadata: Metadata = {
  title: "Free Tools for Government Job Forms",
  description: "Check your eligibility for open jobs, find your age on the cut-off date, resize photos and signatures, make PDFs and see in-hand pay.",
  alternates: { canonical: "/tools" },
}

export default function ToolsPage() {
  return (
    <div className="cj-home min-h-screen text-foreground">
      <div className="cj-tools" data-tint="blue">
        <header className="tool-hero pb-6 pt-6 sm:pb-8">
          <div className="cj-container">
            <BreadcrumbNav segments={[{ label: "Free tools", href: "/tools" }]} />
            <h1 className="cj-title mt-6">Free tools for government job forms</h1>
            <p className="cj-lead mt-1 max-w-2xl text-muted-foreground">Check if you can apply, prepare your files, practise for the exam and see what the job pays.</p>
          </div>
        </header>
        <div className="cj-container pb-16">
          <ToolGroups />
          <p className="mt-8 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Exam limits, upload sizes and pay rates link to the notice or order they come from. Your birth date, photos and documents are handled in your browser and are not sent to us. ChayanJobs is not a government website, and the official notice always decides.
          </p>
        </div>
      </div>
    </div>
  )
}
