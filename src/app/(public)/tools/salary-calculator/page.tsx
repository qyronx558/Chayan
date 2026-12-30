import type { Metadata } from "next"
import SalaryCalculatorClient from "@/components/tools/SalaryCalculatorClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"
import { DA_RATE } from "@/lib/tools/pay-rules"

export const metadata: Metadata = {
  title: "Government Salary Calculator: In-hand Pay by Pay Level",
  description: `Monthly in-hand pay for central government pay levels 1 to 14 with ${DA_RATE.percent}% DA, HRA by city, transport allowance, NPS or UPS, CGHS and income tax for 2026-27.`,
  alternates: { canonical: "/tools/salary-calculator" },
}

const FAQ: ToolFaq[] = [
  { q: "Which DA rate is used?", a: `${DA_RATE.percent}% of basic pay, in force from 1 July 2026. The government changes it twice a year, and we update this page after each order.` },
  { q: "Why is HRA 30%, 20% or 10%?", a: "The rates started at 24%, 16% and 8%. They rose when DA passed 25% and again when it passed 50%. The largest cities get 30%, medium cities 20% and other places 10%." },
  { q: "Is this the salary in the 8th Pay Commission?", a: "No. These are the rates paid today. The 8th Pay Commission has not reported and nothing is approved. The page has a separate “what if” for the basic pay." },
  { q: "Does it work for banks and state jobs?", a: "No. Banks, public companies and state governments have their own pay scales and allowances. Use the pay details in their notices." },
]

export default function Page() {
  return (
    <ToolShell slug="salary-calculator" title="Salary explorer" subtitle="What a central government job pays in hand each month, and what is cut from it." disclaimer="This is an estimate from published rates. Your office's pay slip and orders decide the real amount." faq={FAQ}>
      <SalaryCalculatorClient />
    </ToolShell>
  )
}
