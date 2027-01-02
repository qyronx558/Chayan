import type { Metadata } from "next"
import MarksCalculatorClient from "@/components/tools/MarksCalculatorClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"

export const metadata: Metadata = {
  title: "Exam Marks Calculator with Negative Marking: SSC and IBPS",
  description: "Count your marks from the answer key. Uses the questions, marks and negative marking printed in the SSC CGL, CHSL, Stenographer, SI, IBPS PO and Clerk notices.",
  alternates: { canonical: "/tools/marks-calculator" },
}

const FAQ: ToolFaq[] = [
  { q: "How much is cut for a wrong answer in SSC CGL?", a: "In the 2026 notice, 0.50 marks in Tier I, 1 mark in the objective sections of Tier II Paper I, and 0.50 marks in Paper II and Paper III." },
  { q: "How does negative marking work in IBPS exams?", a: "One fourth of the marks of that question is cut. In the PO preliminary exam the marks for each question differ by subject, so the cut differs too." },
  { q: "Will my final marks be the same?", a: "Not always. When an exam runs in several shifts, the marks are normalised, which can move them up or down. The answer key can also change after objections." },
  { q: "Why is UPSC not in the list?", a: "The UPSC notice gives the marks and the one-third cut, but not the number of questions. Choose “Another exam” and type them from your question paper." },
]

export default function Page() {
  return (
    <ToolShell slug="marks-calculator" title="Exam marks calculator" subtitle="Your marks after negative marking, part by part." disclaimer="These are raw marks. Normalisation and a revised answer key can change them." faq={FAQ}>
      <MarksCalculatorClient />
    </ToolShell>
  )
}
