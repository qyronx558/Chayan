import type { Metadata } from "next"
import DocumentKitClient from "@/components/tools/DocumentKitClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"

export const metadata: Metadata = {
  title: "PDF Maker for Forms: Photos to PDF, Join and Compress",
  description: "Turn photos of certificates into a PDF, join PDFs, remove or rotate pages, and bring the file under a KB limit. Works in your browser, so documents are never uploaded.",
  alternates: { canonical: "/tools/document-kit" },
}

const FAQ: ToolFaq[] = [
  { q: "Are my documents uploaded?", a: "No. The PDF is made inside your browser. Your certificates and ID papers never leave your phone or computer." },
  { q: "How does it make a PDF smaller?", a: "It first saves the file more tightly without changing the pages. If that is not enough, it asks before redrawing the pages as pictures. After that, text cannot be selected, so check that small print is still readable." },
  { q: "Why can't it reach my limit?", a: "It stops when small print would become hard to read, because an unreadable certificate can get a form rejected. Remove extra pages or split the documents into separate files." },
  { q: "Can it open a PDF with a password?", a: "No. Open the file with its password, save or print a copy without one, and add that copy." },
]

export default function Page() {
  return (
    <ToolShell slug="document-kit" title="PDF maker for forms" subtitle="Photos to PDF, join files, fix pages and get under the KB limit." disclaimer="Check the finished file before you upload it, and follow the document rules in the official notice." faq={FAQ}>
      <DocumentKitClient />
    </ToolShell>
  )
}
