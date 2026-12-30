import Link from "next/link"
import { Callout, DocSection, Faq, InfoTable } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "age-relaxation-and-reservation",
  title: "Age relaxation and reservation in government jobs, explained",
  description: "How category reservation and age relaxation work in central government recruitment, with worked examples and the certificates you need.",
  group: "guides",
  minutes: 10,
  toc: [
    { id: "two-ideas", title: "Two different ideas" },
    { id: "reservation", title: "Reservation in central jobs" },
    { id: "age", title: "Age relaxation in central jobs" },
    { id: "examples", title: "Worked examples" },
    { id: "certificates", title: "Certificates that prove your category" },
    { id: "states", title: "State jobs are different" },
    { id: "faq", title: "Questions" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        Category decides three things in almost every government recruitment: how many seats you compete for, how old you
        may be, and how much fee you pay. It also decides which certificate you must show at document verification. This
        guide explains the usual central government rules. The notification of each recruitment is still the final word,
        because a few posts have their own rules.
      </p>

      <DocSection id="two-ideas" title="Two different ideas">
        <p>
          <strong>Reservation</strong> sets aside a share of vacancies for a category. <strong>Age relaxation</strong> raises
          the maximum age for a category. They usually go together, but not always: EWS candidates get reserved seats in
          central jobs but no age relaxation, and ex-servicemen get age relaxation even when they apply as unreserved
          candidates.
        </p>
      </DocSection>

      <DocSection id="reservation" title="Reservation in central jobs">
        <p>For direct recruitment on an all-India basis by open competition, central government posts are reserved as follows.</p>
        <InfoTable
          head={["Category", "Share of vacancies", "Who qualifies"]}
          rows={[
            ["Scheduled Castes (SC)", "15%", "Castes listed for your state in the Constitution (Scheduled Castes) Orders"],
            ["Scheduled Tribes (ST)", "7.5%", "Tribes listed for your state in the Constitution (Scheduled Tribes) Orders"],
            ["Other Backward Classes (OBC)", "27%", "Castes in the central OBC list, and only the non-creamy layer"],
            ["Economically Weaker Sections (EWS)", "10%", "Not covered by SC, ST or OBC reservation, and family income below ₹8 lakh a year with asset limits"],
            ["Unreserved (UR)", "The rest", "Everyone, including reserved candidates who do not claim reservation"],
          ]}
        />
        <p>
          Persons with benchmark disabilities (PwBD), ex-servicemen and some other groups get <strong>horizontal</strong>{" "}
          reservation. Their seats are counted inside each category above rather than as a separate share. A PwBD candidate
          from the OBC category, for example, is adjusted against the OBC vacancies.
        </p>
        <Callout tone="important" title="Reserved candidates can win unreserved seats">
          If you are from a reserved category and your marks are high enough without any relaxation, you are selected
          against an unreserved vacancy and your category seat goes to the next person in your category. Using a relaxation
          (such as extra age or a lower qualifying standard) can change this, so read the notification’s rules on “own merit”.
        </Callout>
      </DocSection>

      <DocSection id="age" title="Age relaxation in central jobs">
        <p>Relaxation is added to the upper age limit. The usual central rules are:</p>
        <InfoTable
          head={["Category", "Extra years above the upper limit"]}
          rows={[
            ["SC / ST", "5 years"],
            ["OBC (non-creamy layer)", "3 years"],
            ["PwBD, unreserved", "10 years"],
            ["PwBD, OBC", "13 years"],
            ["PwBD, SC / ST", "15 years"],
            ["EWS", "No relaxation"],
            ["Ex-servicemen", "Usually the length of military service plus 3 years, subject to the limits in the notification"],
          ]}
          caption="Some recruitments add other groups, such as central government employees or widows. Check the notification."
        />
        <p>
          Age is counted on the cut-off date the notification gives (“age as on …”), not on the day you apply. The{" "}
          <Link href="/tools/age-calculator">Age Calculator</Link> does this calculation and adds your category’s relaxation.
        </p>
      </DocSection>

      <DocSection id="examples" title="Worked examples">
        <p>Take a post with an age limit of 18 to 27 years, counted as on 1 January.</p>
        <InfoTable
          head={["Candidate", "Age on 1 January", "Upper limit for them", "Eligible?"]}
          rows={[
            ["Unreserved", "27 years 4 months", "27", "No"],
            ["OBC (non-creamy layer)", "29 years 11 months", "27 + 3 = 30", "Yes"],
            ["SC", "31 years 6 months", "27 + 5 = 32", "Yes"],
            ["EWS", "27 years 1 month", "27", "No"],
            ["PwBD, OBC", "39 years", "27 + 13 = 40", "Yes"],
          ]}
        />
        <p>
          “18 to 27 years” normally means you must not have turned 27 by the cut-off date. The SSC CGL 2026 notice, for
          example, allows birth dates from 2 August 1999 to 1 August 2008 for an age counted on 1 August 2026. Use the
          birth dates in the notification when they are given: a few departments word the limit differently.
        </p>
      </DocSection>

      <DocSection id="certificates" title="Certificates that prove your category">
        <ul>
          <li><strong>SC / ST:</strong> caste or tribe certificate from the competent authority of your state, in the format the notification asks for.</li>
          <li><strong>OBC:</strong> an OBC non-creamy layer certificate in the central government format. A state OBC certificate is often not accepted for central jobs, and the certificate must be recent enough for the date the notification names.</li>
          <li><strong>EWS:</strong> an income and asset certificate for the financial year the notification names. It is based on the previous year’s income, so a new one is usually needed each year.</li>
          <li><strong>PwBD:</strong> a disability certificate showing a benchmark disability of at least 40%, issued by the competent medical authority.</li>
          <li><strong>Ex-servicemen:</strong> discharge certificate or, if still serving, the undertaking the notification asks for.</li>
        </ul>
        <Callout tone="warning" title="The most common rejection at document verification">
          Claiming a category in the form and then showing a certificate in the wrong format, from the wrong year or issued
          after the cut-off date. Check the format and date rules in the notification before you apply, and get the
          certificate early.
        </Callout>
      </DocSection>

      <DocSection id="states" title="State jobs are different">
        <p>
          Each state sets its own reservation percentages, category lists and age limits. Many states give reservation only
          to their own residents, and some add groups such as women, sportspersons or local-language speakers. Candidates from
          other states usually compete as unreserved. For state jobs, read the reservation table in that state’s notification
          rather than applying the central numbers above.
        </p>
      </DocSection>

      <DocSection id="faq" title="Questions">
        <Faq q="My OBC certificate is from my state. Can I use it for an SSC or railway job?">
          <p>Only if your caste is also in the central OBC list and the certificate is in the central format with the non-creamy layer clause. Otherwise apply for the central-format certificate from your tehsil or district office.</p>
        </Faq>
        <Faq q="Can I change my category after applying?">
          <p>Usually only during the correction window. After that, most boards do not allow it. A category claimed without a valid certificate can lead to rejection even after you pass the exam.</p>
        </Faq>
        <Faq q="Do EWS candidates pay a lower fee?">
          <p>It depends on the recruitment. Many central notifications exempt SC, ST, PwBD, ex-servicemen and women from the fee but not EWS. Read the fee section.</p>
        </Faq>
      </DocSection>
    </>
  )
}
