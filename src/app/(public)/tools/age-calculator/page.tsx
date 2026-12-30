import type { Metadata } from "next"
import AgeCalculatorClient from "@/components/tools/AgeCalculatorClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"

export const metadata: Metadata = {
  title: "Age Calculator for Government Exams: Age on the Cut-off Date",
  description: "Find your exact age in years, months and days on any cut-off date, and check it against the limits in the SSC, UPSC and IBPS notices with category relaxation.",
  alternates: { canonical: "/tools/age-calculator" },
}

const FAQ: ToolFaq[] = [
  { q: "The limit is 27. Can I apply after my 27th birthday?", a: "Usually not. The SSC CGL 2026 notice prints 18 to 27 years on 1 August 2026 as birth dates from 2 August 1999 to 1 August 2008. Someone born on 1 August 1999 turns 27 on that day and is not allowed. A few departments word it differently, so read the birth dates in the notice." },
  { q: "Which date is age counted on?", a: "On the cut-off date printed in the notice, not on the day you apply. Look for the words “age as on” or “crucial date”." },
  { q: "How many extra years does my category get?", a: "In central recruitment it is normally 5 years for SC and ST, 3 for OBC (non-creamy layer) and 10 for persons with disabilities, added to the category's years. State governments have their own rules." },
  { q: "Which birth date should I use?", a: "The one on your Class 10 certificate. Recruiters check your form against it." },
]

export default function Page() {
  return (
    <ToolShell slug="age-calculator" title="Age calculator" subtitle="Your exact age on the cut-off date, and whether it is inside the limit." disclaimer="The official notice always decides how age is counted and who gets extra years." faq={FAQ}>
      <AgeCalculatorClient />
    </ToolShell>
  )
}
