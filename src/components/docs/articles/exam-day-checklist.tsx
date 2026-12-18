import Link from "next/link"
import { Callout, DocSection, Faq, Step, Steps } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "exam-day-checklist",
  title: "Exam day checklist for computer-based government exams",
  description: "What to do the week before, what to carry, what to leave at home and how to use the time inside the exam hall.",
  group: "guides",
  minutes: 7,
  toc: [
    { id: "week", title: "The week before" },
    { id: "carry", title: "What to carry" },
    { id: "leave", title: "What to leave at home" },
    { id: "centre", title: "At the centre" },
    { id: "inside", title: "Inside the exam" },
    { id: "faq", title: "Questions" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        Most large recruitment exams are now computer-based tests (CBT) at private test centres with strict entry rules.
        Candidates lose exams every year at the gate, not in the hall: a missing identity proof, a late arrival or a forbidden
        item. This checklist covers what the instructions on most admit cards ask for. Your own admit card’s instructions
        come first.
      </p>

      <DocSection id="week" title="The week before">
        <Steps>
          <Step title="Download the admit card">Admit cards usually open a few days before the exam. Download it as soon as it is out and check your name, photo, category, exam date, shift and centre.</Step>
          <Step title="Report mistakes at once">If anything on the admit card is wrong, contact the board through the helpline or email on its website before the exam day.</Step>
          <Step title="Find the centre">Look the address up on a map, work out the travel time at that hour, and visit it if you can.</Step>
          <Step title="Read the instructions page">It lists the reporting time, gate closing time, allowed items and the identity documents accepted.</Step>
          <Step title="Take a mock test on a computer">Practise with the on-screen layout: question palette, “mark for review” and the timer.</Step>
        </Steps>
        <p>ChayanJobs lists admit card releases for each recruitment on its job page, and <Link href="/docs/alerts-and-newsletter">alerts</Link> can tell you when one is out.</p>
      </DocSection>

      <DocSection id="carry" title="What to carry">
        <ul>
          <li>A printed admit card, in colour if the board asks for it.</li>
          <li>An original photo identity proof with the same name and date of birth as the admit card.</li>
          <li>Passport-size photographs, the same as the one you uploaded, if the admit card asks for them.</li>
          <li>Any certificate the admit card names, such as a disability certificate or the scribe form for a candidate who uses a scribe.</li>
          <li>A transparent water bottle and a simple pen only if the instructions allow them.</li>
        </ul>
        <Callout tone="important" title="Name mismatch">
          If your name on the identity proof is spelt differently from the admit card, carry the document that proves the
          change, such as a gazette notification. Without it, entry can be refused.
        </Callout>
      </DocSection>

      <DocSection id="leave" title="What to leave at home">
        <p>
          Mobile phones, smart watches, earphones, calculators, bags, wallets and paper are almost always banned. Many centres
          have no safe place to keep them, so do not bring them. Some boards also ban metal items such as belts, large
          jewellery or shoes with thick soles. Wear simple clothes.
        </p>
      </DocSection>

      <DocSection id="centre" title="At the centre">
        <ul>
          <li>Arrive by the reporting time printed on the admit card, not the exam start time. Gates close well before the exam starts and are not reopened.</li>
          <li>Expect a frisking check, a photograph and often biometric capture (fingerprint or face). Do not apply mehendi or ink on your fingers.</li>
          <li>You are given a seat and a system number. Sit only at your assigned system.</li>
        </ul>
      </DocSection>

      <DocSection id="inside" title="Inside the exam">
        <ol>
          <li>Check that the screen shows your name and photo, and the correct exam and language.</li>
          <li>Read the instructions page during the time given; note the marking scheme and negative marks.</li>
          <li>Go through the paper in one pass, answering what you are sure about and marking the rest for review.</li>
          <li>Watch the colour key in the question palette: some exams count “marked for review” answers and some do not.</li>
          <li>If the computer freezes, raise your hand at once. Your time is saved and the invigilator moves you to another system.</li>
          <li>Rough sheets must be returned at the end. Do not take anything out of the hall.</li>
        </ol>
      </DocSection>

      <DocSection id="faq" title="Questions">
        <Faq q="My admit card photo is unclear. Will I be stopped?">
          <p>Carry two photographs identical to the one you uploaded and an original photo identity proof. If the admit card instructions say what to do, follow them, and contact the board before the exam.</p>
        </Faq>
        <Faq q="Can I change my exam centre or shift?">
          <p>Usually not after admit cards are issued. A few boards allow it only for documented emergencies; check the official notice.</p>
        </Faq>
        <Faq q="When will the answer key be out?">
          <p>Usually a few days to a few weeks after the last shift. See <Link href="/docs/after-the-exam-answer-key-cut-off-merit-list">after the exam</Link> for what to do then.</p>
        </Faq>
      </DocSection>
    </>
  )
}
