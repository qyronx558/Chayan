import Link from "next/link"
import { Callout, DocSection, Step, Steps } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "free-tools",
  title: "Free tools",
  description: "Find jobs you can apply for, check your age on the cut-off date, prepare photos and PDFs for forms, and see your take-home pay.",
  group: "apply",
  minutes: 8,
  toc: [
    { id: "eligibility", title: "Eligibility Checker" },
    { id: "age", title: "Age Calculator" },
    { id: "photo", title: "Photo and Signature Resizer" },
    { id: "pdf", title: "PDF Maker" },
    { id: "typing", title: "Typing Test" },
    { id: "marks", title: "Exam Marks Calculator" },
    { id: "percentage", title: "Percentage and CGPA Calculator" },
    { id: "salary", title: "Salary Explorer" },
    { id: "dowry", title: "Dowry Calculator" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        All tools are free, need no account, and live at <Link href="/tools" className="text-brick underline">/tools</Link>. They
        work inside your browser: your birth date, photos and documents are not sent to us.
      </p>

      <DocSection id="eligibility" title="Eligibility Checker">
        <p>
          Enter your birth date, category and highest qualification. The tool compares them with every open government job on
          ChayanJobs and with the latest notices of major exams. Each answer comes with its reason:
        </p>
        <ul>
          <li><strong>Fits</strong>: your age and qualification match the listing.</li>
          <li><strong>Check the notice</strong>: something is unclear, such as different limits for each post.</li>
          <li><strong>Does not fit</strong>: a limit in the listing rules the job out.</li>
        </ul>
        <Callout tone="note">This is a guide. The official notice always decides, so read it before you pay a fee.</Callout>
        <p><Link href="/tools/eligibility-checker">Open the Eligibility Checker</Link></p>
      </DocSection>

      <DocSection id="age" title="Age Calculator">
        <p>Age limits are counted on a fixed <strong>cut-off date</strong> written in the notification, not on today’s date. This tool does that maths for you.</p>
        <Steps>
          <Step title="Enter your birth date">Use the one on your Class 10 certificate.</Step>
          <Step title="Choose what to check against">Pick an exam, or type the date and limits from any notification.</Step>
          <Step title="Read the answer">You see your exact age, the birth dates allowed, and the last day you stay under the limit.</Step>
        </Steps>
        <p><Link href="/tools/age-calculator">Open the Age Calculator</Link></p>
      </DocSection>

      <DocSection id="photo" title="Photo and Signature Resizer">
        <p>Online forms reject photos and signatures that are the wrong size. This tool makes them fit.</p>
        <Steps>
          <Step title="Choose the exam and document">The size and KB range come from the official instructions. For any other form, type them in.</Step>
          <Step title="Choose the picture">Pick it from your phone or computer, then drag and zoom until it looks right.</Step>
          <Step title="Download">The file lands between the minimum and maximum KB.</Step>
        </Steps>
        <Callout tone="tip" title="Private by design">
          Your photo never leaves your device. The resizing happens inside your browser and nothing is uploaded to ChayanJobs.
        </Callout>
        <p><Link href="/tools/photo-resizer">Open the Photo and Signature Resizer</Link></p>
      </DocSection>

      <DocSection id="pdf" title="PDF Maker">
        <p>
          Add photos or PDFs, put the pages in order, turn or remove any page, and save one PDF. If the form has a KB limit, choose
          it and the tool makes the file smaller. It tells you when a limit cannot be reached without spoiling small print.
        </p>
        <p><Link href="/tools/document-kit">Open the PDF Maker</Link></p>
      </DocSection>

      <DocSection id="typing" title="Typing Test">
        <p>
          Practise for 15 seconds to 5 minutes, or with the time and speed in the SSC CHSL and CGL notices. Choose sentences, common
          words, numbers and signs, or your own text. Each wrong letter is marked as you type it.
        </p>
        <p>
          After the test you see your speed, accuracy, a chart of your speed, the words you got wrong and the keys you miss most, and
          you can practise just those. Your last twenty results and the count for each key stay on your device.
        </p>
        <Callout tone="note">SSC has its own rules for counting mistakes. This test does not apply them.</Callout>
        <p><Link href="/tools/typing-test">Open the Typing Test</Link></p>
      </DocSection>

      <DocSection id="marks" title="Exam Marks Calculator">
        <p>
          Compare your answers with the answer key, then enter how many were right and wrong in each part. The tool uses the marks and
          negative marking printed in the SSC and IBPS notices. Your final marks can differ after normalisation.
        </p>
        <p><Link href="/tools/marks-calculator">Open the Exam Marks Calculator</Link></p>
      </DocSection>

      <DocSection id="percentage" title="Percentage and CGPA Calculator">
        <p>
          Add the marks of every semester, or enter your CGPA and the rule of your university. You get the percentage with two decimals
          and see if it reaches 50, 55 or 60 percent. It never rounds up, because IBPS counts 59.99% as less than 60%.
        </p>
        <p><Link href="/tools/percentage-calculator">Open the Percentage and CGPA Calculator</Link></p>
      </DocSection>

      <DocSection id="salary" title="Salary Explorer">
        <p>
          Central government jobs state pay as a <strong>pay level</strong>. Choose the level and the city of posting, and the tool shows:
        </p>
        <ul>
          <li>The gross pay, with dearness, house rent and transport allowances.</li>
          <li>What is cut: pension, CGHS, group insurance and income tax.</li>
          <li>Your estimated take-home pay each month.</li>
        </ul>
        <Callout tone="note">This is an estimate from published rates. Banks, public companies and state governments have their own pay rules.</Callout>
        <p><Link href="/tools/salary-calculator">Open the Salary Explorer</Link></p>
      </DocSection>

      <DocSection id="dowry" title="Dowry Calculator">
        <p>
          This is a funny awareness page. Press Predict to watch a short film about a groom whose family asks for a car. Whatever you enter about the groom, the answer is ₹0, because giving, taking and asking for dowry are
          crimes. It helps you check if a present is dowry, shows the punishment in the law, and lists the numbers to call for help.
        </p>
        <p><Link href="/tools/dowry-calculator">Open the Dowry Calculator</Link></p>
      </DocSection>
    </>
  )
}
