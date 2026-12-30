import Link from "next/link"
import { Callout, DocSection, Faq, InfoTable } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "government-salary-pay-level-in-hand",
  title: "Government salary explained: pay level, allowances and in-hand pay",
  description: "How a central government salary is built from the pay level, what DA, HRA and transport allowance add, and what is deducted before it reaches your account.",
  group: "guides",
  minutes: 10,
  toc: [
    { id: "pay-level", title: "Pay level and basic pay" },
    { id: "allowances", title: "Allowances" },
    { id: "deductions", title: "Deductions" },
    { id: "estimate", title: "Estimating your in-hand pay" },
    { id: "growth", title: "How pay grows" },
    { id: "faq", title: "Questions" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        A notification usually says something like “Pay Level 4 (₹25,500 to ₹81,100)”. That is not what you will receive each
        month. This guide explains how the figure in the notification becomes the amount in your bank account, using the
        central government’s 7th Pay Commission structure that most central jobs follow today.
      </p>

      <DocSection id="pay-level" title="Pay level and basic pay">
        <p>
          The pay matrix has levels. Each post is fixed at one level, and you join at the first step of that level. The first
          step is your starting <strong>basic pay</strong>, the number every allowance and deduction is calculated from.
        </p>
        <InfoTable
          head={["Pay level", "Starting basic pay (per month)", "Example posts"]}
          rows={[
            ["Level 1", "₹18,000", "Multi-tasking staff, railway Group D posts"],
            ["Level 2", "₹19,900", "Lower division clerk"],
            ["Level 3", "₹21,700", "Constables in many central forces"],
            ["Level 4", "₹25,500", "Postal and sorting assistant"],
            ["Level 5", "₹29,200", "Data entry operator posts in some departments"],
            ["Level 6", "₹35,400", "Junior engineer posts recruited through SSC"],
            ["Level 7", "₹44,900", "Inspectors in tax departments, assistant section officers"],
            ["Level 8", "₹47,600", "Assistant audit officer"],
            ["Level 10", "₹56,100", "Group A entry, such as officers recruited through UPSC civil services"],
          ]}
          caption="The post a level is used for differs between departments. The notification always states the level of each post."
        />
        <p>State governments, public sector banks and public sector companies have their own pay scales, so this table applies to central government posts only.</p>
      </DocSection>

      <DocSection id="allowances" title="Allowances">
        <InfoTable
          head={["Allowance", "How it is worked out"]}
          rows={[
            ["Dearness Allowance (DA)", "A percentage of basic pay that rises with inflation. The government revises the rate twice a year."],
            ["House Rent Allowance (HRA)", "A percentage of basic pay that depends on the city class: 30% in X cities, 20% in Y cities, 10% in Z cities, at the current DA level. Not paid if you live in government housing."],
            ["Transport Allowance (TA)", "A fixed monthly amount that depends on your pay level and city, plus DA on it."],
            ["Special allowances", "Some posts get extra allowances, such as risk, hardship area, uniform or night duty allowances."],
          ]}
        />
        <Callout tone="note">The DA rate changes every six months, so we do not print a figure here. The <Link href="/tools/salary-calculator">Salary Explorer</Link> uses the current rate.</Callout>
      </DocSection>

      <DocSection id="deductions" title="Deductions">
        <ul>
          <li><strong>Pension contribution:</strong> employees who joined after 1 January 2004 are under the National Pension System, where 10% of basic pay plus DA is deducted and the government adds its own share. From April 2025 central employees can also choose the Unified Pension Scheme, which also takes 10% from the employee but pays a pension under different rules.</li>
          <li><strong>Group insurance:</strong> a small fixed amount under the Central Government Employees Group Insurance Scheme.</li>
          <li><strong>Income tax:</strong> deducted at source if your yearly taxable income crosses the limit for your chosen tax regime.</li>
          <li><strong>Professional tax:</strong> a small monthly amount in states that levy it.</li>
          <li><strong>Other:</strong> licence fee for government housing, loan recoveries or society contributions, where they apply.</li>
        </ul>
      </DocSection>

      <DocSection id="estimate" title="Estimating your in-hand pay">
        <p>Follow these steps for any post, using the current DA rate:</p>
        <ol>
          <li>Find the starting basic pay of the post’s level.</li>
          <li>Add DA: basic pay × current DA rate.</li>
          <li>Add HRA for your posting city: basic pay × 30%, 20% or 10%.</li>
          <li>Add transport allowance for your level and city, with DA on it.</li>
          <li>The total is your <strong>gross pay</strong>.</li>
          <li>Subtract the pension contribution (10% of basic plus DA under NPS), group insurance and any tax. What remains is your <strong>in-hand pay</strong>.</li>
        </ol>
        <p>
          Because HRA depends on the city, the same post pays noticeably more in a large city. The posting city is often not
          known until allocation, so compare posts on gross pay in a Y or Z city to be safe.
        </p>
      </DocSection>

      <DocSection id="growth" title="How pay grows">
        <ul>
          <li><strong>Annual increment:</strong> basic pay moves one step up the level each year, roughly 3%.</li>
          <li><strong>DA revisions:</strong> twice a year, increasing every allowance calculated on DA.</li>
          <li><strong>Promotion:</strong> moves you to a higher level.</li>
          <li><strong>Financial upgradation:</strong> if you are not promoted for many years, schemes such as MACP move you to the next level.</li>
          <li><strong>Pay commissions:</strong> every few years a new pay commission revises the whole matrix. The 8th Pay Commission has been set up; when its recommendations are adopted, the figures above will change.</li>
        </ul>
      </DocSection>

      <DocSection id="faq" title="Questions">
        <Faq q="What is the difference between “pay scale” and “pay level”?">
          <p>Older notifications used pay scales with grade pay. Since the 7th Pay Commission, central posts use pay levels. Many notifications still show both.</p>
        </Faq>
        <Faq q="Is the salary during training the same?">
          <p>Often yes, but some posts pay a fixed stipend during training. The notification or the offer letter says so.</p>
        </Faq>
        <Faq q="Why do websites show different in-hand figures for the same post?">
          <p>They use different DA rates, city classes and deductions. Check the assumptions before comparing, or use the Salary Explorer with your own choices.</p>
        </Faq>
      </DocSection>
    </>
  )
}
