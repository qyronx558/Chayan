import type { Metadata } from "next"
import PercentageCalculatorClient from "@/components/tools/PercentageCalculatorClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"

export const metadata: Metadata = {
  title: "Percentage and CGPA Calculator for Government Job Forms",
  description: "Turn semester marks or a CGPA into the percentage a job form asks for, and check if it reaches 50, 55 or 60 percent without rounding up.",
  alternates: { canonical: "/tools/percentage-calculator" },
}

const FAQ: ToolFaq[] = [
  { q: "Should I average the percentage of each semester?", a: "No. The IBPS PO 2026 notice says to add the marks of all subjects in all semesters and divide by the total maximum marks. An average is wrong when semesters have different maximum marks." },
  { q: "Is 59.99% counted as 60%?", a: "Not in IBPS recruitment. Its notice says 59.99% is treated as less than 60%, and 54.99% as less than 55%. Check your own notice for other exams." },
  { q: "How do I turn CGPA into a percentage?", a: "Use the rule of your own university. IBPS asks candidates to convert by it and to show proof of the rule at the interview or document check." },
  { q: "Which subjects should I count?", a: "IBPS counts all subjects, including optional and additional ones, even if your university decides the class on honours marks only." },
]

export default function Page() {
  return (
    <ToolShell slug="percentage-calculator" title="Percentage and CGPA calculator" subtitle="The percentage a job form asks for, and whether it reaches the limit." disclaimer="Your mark sheet, your university's rule and the notice decide the final figure." faq={FAQ}>
      <PercentageCalculatorClient />
    </ToolShell>
  )
}
