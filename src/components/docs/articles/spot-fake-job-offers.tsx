import Link from "next/link"
import { Callout, DocSection, Faq, InfoTable, Step, Steps } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "spot-fake-government-job-offers",
  title: "How to spot a fake government job offer",
  description: "The warning signs of recruitment scams, how to check any notice or appointment letter, and what to do if you have already paid.",
  group: "guides",
  minutes: 8,
  toc: [
    { id: "how", title: "How the scams work" },
    { id: "signs", title: "Warning signs" },
    { id: "check", title: "Checking a notice in five minutes" },
    { id: "paid", title: "If you have already paid" },
    { id: "faq", title: "Questions" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        Every large recruitment brings copies of it: fake websites, fake WhatsApp forwards and fake appointment letters. They
        target people who want a government job badly, and they cost families real money. The good news is that every scam
        breaks at least one rule that real government recruitment always follows.
      </p>

      <DocSection id="how" title="How the scams work">
        <ul>
          <li><strong>Fake recruitment websites</strong> copy the look of a ministry or board and collect an “application fee”.</li>
          <li><strong>Direct-selection offers</strong> promise a job “without exam” through a contact, a quota or a “management seat”.</li>
          <li><strong>Fake appointment letters</strong> arrive by email or WhatsApp with a logo and a signature, followed by a request for a “security deposit”, “training fee” or “verification charge”.</li>
          <li><strong>Paid “result” or “merit list” links</strong> claim you were selected and ask for money to download the letter.</li>
        </ul>
      </DocSection>

      <DocSection id="signs" title="Warning signs">
        <InfoTable
          head={["Real recruitment", "Scam"]}
          rows={[
            ["Fee paid only on the official portal, through its payment gateway", "Fee sent to a personal bank account, UPI ID or wallet"],
            ["Selection through a published process: exam, skill test, interview, merit list", "“Direct joining”, “no exam”, “guaranteed selection”, “last few seats”"],
            ["Notification on the official website of the recruiting body", "Notice only on social media, a blog or a newly made website"],
            ["Letters from official addresses and verifiable on the official site", "Letters from Gmail, Yahoo or other free email addresses"],
            ["No payment after selection, apart from any fee stated in the notification", "Deposit, training, uniform, verification or “file” charges after selection"],
            ["Calm, fixed timelines", "Pressure to pay today or lose the seat"],
          ]}
        />
        <Callout tone="warning" title="One rule catches almost every scam">
          No genuine government recruitment asks you to pay money to a person, a personal account or a UPI ID to get or keep a
          job. If anyone does, stop.
        </Callout>
      </DocSection>

      <DocSection id="check" title="Checking a notice in five minutes">
        <Steps>
          <Step title="Find the recruiting body’s own website">
            Search for the department or board by name and open its official site. Most central and state government sites end
            in gov.in or nic.in. A few public bodies use other addresses, such as ibps.in or sbi.co.in, so confirm the address
            from a source you already trust, such as an earlier official notice.
          </Step>
          <Step title="Look for the same notice there">Open the recruitment or careers section. If the notice is not there, treat it as fake until proven otherwise.</Step>
          <Step title="Match the details">Compare the advertisement number, post names, vacancy count and dates. Fakes often change one of these.</Step>
          <Step title="Check the payment page">The payment page must be on the official portal, not a separate link or a QR code sent to you.</Step>
          <Step title="Check on ChayanJobs">Every job page here links to the official notification and the official site, and shows where the information was checked.</Step>
        </Steps>
        <p>
          The <Link href="/docs/official-site-viewer">official-site viewer</Link> shows the real address of the page you are on,
          so you can see when a link sends you somewhere unexpected.
        </p>
      </DocSection>

      <DocSection id="paid" title="If you have already paid">
        <ol>
          <li>Call the national cyber crime helpline, <strong>1930</strong>, as soon as possible. Money is easier to stop in the first hours.</li>
          <li>File a complaint at <strong>cybercrime.gov.in</strong> with screenshots, the website address, the account or UPI ID, and payment receipts.</li>
          <li>Tell your bank and ask it to raise a fraud dispute on the transaction.</li>
          <li>Do not pay anyone who offers to “recover” the money for a fee. That is usually a second scam.</li>
          <li>Warn others: report the fake page or account on the platform where you found it.</li>
        </ol>
      </DocSection>

      <DocSection id="faq" title="Questions">
        <Faq q="Is it a scam if I am asked for a fee at all?">
          <p>No. Many real recruitments charge an application fee. The difference is where you pay: only on the official portal, the amount stated in the notification, and before selection, not after.</p>
        </Faq>
        <Faq q="Someone says they know an officer who can get me selected. Is that possible?">
          <p>No. Selection depends on published merit lists. Offers like this are either fraud or a crime for both sides.</p>
        </Faq>
        <Faq q="I saw a job on ChayanJobs that looks wrong. What should I do?">
          <p>Use “Report an error” on the page. We check the report against the official source and correct or remove the post.</p>
        </Faq>
      </DocSection>
    </>
  )
}
