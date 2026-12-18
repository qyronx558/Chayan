import Link from "next/link"
import { Callout, DocSection, Faq, Step, Steps } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "after-the-exam-answer-key-cut-off-merit-list",
  title: "After the exam: answer keys, objections, cut-offs and merit lists",
  description: "What happens between the exam and the joining letter, how to raise an objection that counts, and how to read a cut-off and merit list.",
  group: "guides",
  minutes: 9,
  toc: [
    { id: "timeline", title: "The usual sequence" },
    { id: "answer-key", title: "Checking the answer key" },
    { id: "objections", title: "Raising an objection that counts" },
    { id: "normalisation", title: "Normalisation across shifts" },
    { id: "cutoff", title: "Reading cut-offs and merit lists" },
    { id: "after", title: "From result to joining" },
    { id: "faq", title: "Questions" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        The exam is not the end of a recruitment. For weeks or months after it, boards publish keys, results and lists, each
        with short windows for you to act. Knowing the sequence lets you prepare for the next stage instead of waiting.
      </p>

      <DocSection id="timeline" title="The usual sequence">
        <Steps>
          <Step title="Provisional answer key">Published with your response sheet, usually a few days to a few weeks after the exam.</Step>
          <Step title="Objection window">A few days to challenge answers you believe are wrong, often with a fee per question.</Step>
          <Step title="Final answer key">Published with or after the result, reflecting accepted objections.</Step>
          <Step title="Result and cut-off">Lists of candidates who qualified for the next stage, with category-wise cut-off marks.</Step>
          <Step title="Next stages">Skill test, physical test, interview, document verification and medical examination, as the notification describes.</Step>
          <Step title="Final merit list and allocation">Selected candidates, with the post, department or zone allotted.</Step>
        </Steps>
        <p>Results, answer keys and admit cards for each recruitment are listed on its ChayanJobs job page, under its journey, as they are published.</p>
      </DocSection>

      <DocSection id="answer-key" title="Checking the answer key">
        <ol>
          <li>Download your own response sheet from the official site, not a copy from social media. It shows the question set you got and the options you marked.</li>
          <li>Count correct, wrong and unattempted answers, and apply the negative marking stated in the notification.</li>
          <li>Note every question where you are sure the official key is wrong, with the question ID.</li>
        </ol>
        <Callout tone="tip">Save a PDF of your response sheet straight away. Some boards remove it after the objection window closes.</Callout>
      </DocSection>

      <DocSection id="objections" title="Raising an objection that counts">
        <ul>
          <li>Challenge only answers you can prove. Each objection usually costs a fee, refunded only if accepted on some portals.</li>
          <li>Give a short reason and an authoritative source: a standard textbook, an NCERT book, a government publication or an official report. Coaching notes and videos are rarely accepted.</li>
          <li>Use the question ID from the response sheet, not the question number, because the order differs between shifts.</li>
          <li>Submit before the window closes. Late objections are not considered.</li>
        </ul>
      </DocSection>

      <DocSection id="normalisation" title="Normalisation across shifts">
        <p>
          Large exams run in many shifts with different question papers, so one shift can be harder than another. Many boards
          adjust raw marks with a published normalisation method so that candidates from a hard shift are not disadvantaged.
          Your normalised score can be higher or lower than your raw score, and cut-offs are applied to the normalised score
          when the board uses it.
        </p>
        <p>The notification or the result notice names the method. Score estimates from websites before the result are only estimates.</p>
      </DocSection>

      <DocSection id="cutoff" title="Reading cut-offs and merit lists">
        <ul>
          <li><strong>Qualifying marks</strong> are the minimum to pass a stage. <strong>Cut-off marks</strong> are the marks of the last candidate shortlisted in each category. Passing is not the same as being shortlisted.</li>
          <li>Cut-offs are published separately for each category and often for each post or zone.</li>
          <li>Merit lists are usually PDFs of roll numbers. Search the file for your roll number with the find function of your PDF reader.</li>
          <li>A provisional list can change after document verification, when candidates who fail it are removed and others move up.</li>
        </ul>
      </DocSection>

      <DocSection id="after" title="From result to joining">
        <p>
          After the final merit list, selected candidates usually go through character and antecedent verification, a medical
          examination and the issue of an offer or appointment letter by the department, not by the recruiting board. This step
          can take months. Keep your contact details current on the official portal, and keep checking it. See{" "}
          <Link href="/docs/documents-for-government-job-applications">documents for government jobs</Link> for what to carry
          at each stage.
        </p>
      </DocSection>

      <DocSection id="faq" title="Questions">
        <Faq q="My score is above last year’s cut-off. Am I selected?">
          <p>Not necessarily. Cut-offs change every year with vacancies, difficulty and the number of candidates. Prepare for the next stage until the official list is out.</p>
        </Faq>
        <Faq q="My objection was rejected. Can I appeal?">
          <p>Usually there is no appeal within the recruitment process. The final answer key is binding unless a court orders otherwise.</p>
        </Faq>
        <Faq q="I passed but my name is not on the list for the next stage. Why?">
          <p>Shortlisting is often a fixed multiple of vacancies in each category. If more candidates passed than that number, only the top scorers move on.</p>
        </Faq>
      </DocSection>
    </>
  )
}
