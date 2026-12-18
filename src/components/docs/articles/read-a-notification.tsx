import Link from "next/link"
import { Callout, DocSection, Faq, InfoTable, Step, Steps } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "how-to-read-a-recruitment-notification",
  title: "How to read a government recruitment notification",
  description: "A section-by-section way to read any recruitment PDF in ten minutes and decide whether to apply.",
  group: "guides",
  minutes: 9,
  toc: [
    { id: "why", title: "Why the notification matters" },
    { id: "order", title: "The order to read it in" },
    { id: "sections", title: "What each section tells you" },
    { id: "traps", title: "Lines people miss" },
    { id: "decide", title: "Deciding in ten minutes" },
    { id: "faq", title: "Questions" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        Every government recruitment starts with a notification, usually a PDF of 20 to 80 pages. Most candidates read the
        first page and the last date, then apply. Most rejected applications fail on something written in the middle. This
        guide gives you a fixed order to read any notification so that you never miss the line that matters to you.
      </p>

      <DocSection id="why" title="Why the notification matters">
        <p>
          The notification is the legal document for that recruitment. If a news site, a coaching channel or even this site
          says something different, the notification wins. Selection boards reject forms on the exact wording of the
          notification, and courts decide disputes on it. Reading it yourself is the single cheapest way to avoid a wasted
          fee, a rejected form or a lost year.
        </p>
        <p>
          Always download it from the official website of the recruiting body. The PDF link on each ChayanJobs job page points
          to the official copy, and the <Link href="/docs/official-site-viewer">official-site viewer</Link> shows you which site you are on.
        </p>
      </DocSection>

      <DocSection id="order" title="The order to read it in">
        <p>Do not read from page one to the end. Read in this order, and stop as soon as you find a reason you cannot apply.</p>
        <Steps>
          <Step title="Important dates">Check the last date, the fee deadline and the exam window. If the form closes tomorrow, everything else must be quick.</Step>
          <Step title="Post-wise vacancy table">Find the exact post you want and its post code. Note the vacancies for your category, not just the total.</Step>
          <Step title="Educational qualification for that post">Read it word for word. “Graduation in any discipline” and “Graduation with Mathematics” are different requirements.</Step>
          <Step title="Age limit and the date it is counted on">Find the phrase “age as on”. Your age on that date decides eligibility, not your age today.</Step>
          <Step title="Age relaxation table">If you belong to a reserved category or are an ex-serviceman, add the relaxation to the maximum age.</Step>
          <Step title="Application fee and exemptions">Many categories pay nothing. Do not pay a fee you are exempt from.</Step>
          <Step title="Selection process and exam pattern">Decide whether you can prepare for it in the time left.</Step>
          <Step title="How to apply and the documents to upload">Read this only after you know you are eligible.</Step>
        </Steps>
      </DocSection>

      <DocSection id="sections" title="What each section tells you">
        <InfoTable
          head={["Section", "What to look for", "Common mistake"]}
          rows={[
            ["Important dates", "Opening date, last date, last date for fee, correction window, exam date", "Assuming the fee can be paid after the form deadline"],
            ["Vacancy details", "Post name, post code, pay level, vacancies by category (UR, OBC, SC, ST, EWS)", "Applying for a post with zero seats in your category"],
            ["Eligibility", "Qualification, subjects, percentage, experience, physical standards", "Applying while the final-year result is out after the allowed cut-off date"],
            ["Age limit", "Minimum and maximum age and the “as on” date", "Counting age on the date of applying"],
            ["Fee", "Amount per category and who is exempt", "Paying through an unofficial agent or link"],
            ["Selection process", "Stages: written exam, skill test, physical test, interview, document verification, medical", "Ignoring a qualifying skill test until it is too late to practise"],
            ["How to apply", "Registration steps, photo and signature size, documents to upload", "Uploading an old photo or a signature in the wrong ink colour"],
          ]}
        />
      </DocSection>

      <DocSection id="traps" title="Lines people miss">
        <ul>
          <li><strong>Essential versus desirable qualification.</strong> Essential means you cannot apply without it. Desirable only helps in shortlisting.</li>
          <li><strong>“Should possess on the closing date”.</strong> If the notification says this, a result declared after the last date does not count.</li>
          <li><strong>Domicile.</strong> Many state jobs give reservation only to residents of that state. Candidates from other states can often still apply, but only as unreserved (general) candidates.</li>
          <li><strong>One post or many.</strong> Some notifications let you apply for several posts with one form. Others reject multiple forms from the same person.</li>
          <li><strong>Correction window.</strong> Note its dates. After it closes, most details cannot be changed.</li>
          <li><strong>Corrigendum.</strong> A later notice can change dates, add posts or change rules. Check the recruitment page again before you pay and before the exam.</li>
        </ul>
        <Callout tone="warning" title="Never skip the corrigendum">
          A corrigendum overrides the original notification. ChayanJobs adds them to the job page when they are published, but
          the official recruitment page is always the first place they appear.
        </Callout>
      </DocSection>

      <DocSection id="decide" title="Deciding in ten minutes">
        <p>Answer these five questions from the notification. If any answer is “no”, do not pay the fee.</p>
        <ol>
          <li>Is the form still open, including the fee payment?</li>
          <li>Is there at least one seat for my category in the post I want?</li>
          <li>Do I hold the essential qualification on the date the notification names?</li>
          <li>Am I inside the age limit on the “as on” date, after adding my relaxation?</li>
          <li>Can I meet any physical, language or domicile requirement?</li>
        </ol>
        <p>
          The <Link href="/tools/age-calculator">Age Calculator</Link> answers the fourth question exactly, and the{" "}
          <Link href="/tools/eligibility-checker">Eligibility Checker</Link> lists the open jobs that match your qualification.
        </p>
      </DocSection>

      <DocSection id="faq" title="Questions">
        <Faq q="The notification is only in Hindi or a regional language. Is there an English version?">
          <p>Most central bodies publish both. State bodies often publish only in the state language. If there is only one version, it is the official one; ask a friend or teacher to read the eligibility section with you rather than relying on a summary.</p>
        </Faq>
        <Faq q="A website shows different dates from the PDF. Which do I follow?">
          <p>The official PDF and any later corrigendum. If you find a difference on ChayanJobs, use “Report an error” on the job page so we can fix it.</p>
        </Faq>
        <Faq q="What is a post code?">
          <p>A number or code for each post in a recruitment with many posts. You choose it in the form, and it decides which vacancy table and eligibility rules apply to you.</p>
        </Faq>
      </DocSection>
    </>
  )
}
