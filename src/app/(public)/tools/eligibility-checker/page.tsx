import type { Metadata } from "next"
import EligibilityCheckerClient from "@/components/tools/EligibilityCheckerClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"

export const metadata: Metadata = {
  title: "Eligibility Checker: Government Jobs You Can Apply For",
  description: "Enter your birth date, category and qualification to check open government jobs and exams such as UPSC, SSC CGL, CHSL and IBPS, with the reason and the official notice.",
  alternates: { canonical: "/tools/eligibility-checker" },
}

const FAQ: ToolFaq[] = [
  { q: "Why does it often say “Check the notice”?", a: "Many notices set different limits for each post, ask for a certain subject or experience, or count age in their own way. When our listing leaves any doubt, we say so and give the reason. We do not guess." },
  { q: "Which exams are covered?", a: "UPSC Civil Services, SSC CGL, CHSL, Stenographer and Sub-Inspector, and IBPS PO and Clerk, each from its latest official notice. We add an exam only after reading its notice. The open jobs tab covers every open government job on ChayanJobs." },
  { q: "Do you store my birth date or category?", a: "No. The comparison runs in your browser and your details are not sent to us. They stay on your device only if you tick “Remember on this device”, and you can clear them at any time." },
  { q: "Does it count age relaxation?", a: "For the major exams, yes: SC, ST, OBC (non-creamy layer) and disability, as printed in each notice. Ex-servicemen get extra years based on their service, so the tool sends you to the notice for that." },
]

export default function Page() {
  return (
    <ToolShell slug="eligibility-checker" title="Eligibility checker" subtitle="See which open government jobs and major exams you can apply for, and why." disclaimer="This is a guide, not a decision on your application. The official notice always decides, so read it before you apply or pay a fee." faq={FAQ}>
      <EligibilityCheckerClient />
    </ToolShell>
  )
}
