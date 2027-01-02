import Link from "next/link"
import type { Metadata } from "next"
import { Clause, LegalPaper } from "@/components/legal/LegalPaper"

export const metadata: Metadata = {
  title: "Editorial Policy",
  description: "Editorial Policy of ChayanJobs. Learn about our content standards, fact-checking process, and correction policy.",
  openGraph: {
    title: "Editorial Policy - ChayanJobs",
    description: "Learn about ChayanJobs's content standards and editorial practices.",
  },
}

export default function EditorialPolicyPage() {
  return (
    <LegalPaper kind="editorial" title="Editorial Policy" updated="Last updated: January 2, 2027">

      <Clause title="Our Mission">
        <p>
          ChayanJobs is committed to providing accurate, timely, and reliable information about government job
          opportunities, examination results, admit cards, answer keys, and related announcements across India.
          Our editorial team works diligently to aggregate and present information from official government sources
          in a clear, accessible manner.
        </p>
      </Clause>

      <Clause title="Content Sources">
        <p>
          Job notices, results, admit cards and other recruitment updates on ChayanJobs are sourced from:
        </p>
        <ul>
          <li>Official government websites and portals (e.g., SSC, UPSC, State PSC, Railway Recruitment Boards, etc.)</li>
          <li>Official press releases and notifications published by government departments</li>
          <li>Verified announcements from authorized recruiting bodies</li>
          <li>Links to official sources are always provided for cross-verification</li>
        </ul>
        <p>
          News on <Link href="/blog">QuickX</Link>, our information site, is also based on reports of established news publishers. Every news story
          lists the reports it is based on.
        </p>
      </Clause>

      <Clause title="Fact-Checking Standards">
        <p>
          We follow a rigorous fact-checking process:
        </p>
        <ul>
          <li>Recruitment information is cross-verified against official sources before publication</li>
          <li>Dates, deadlines, and eligibility criteria are verified with original notifications</li>
          <li>We clearly distinguish between factual information and editorial commentary</li>
          <li>Sponsored or promotional content, if any, will be clearly labeled as such</li>
        </ul>
      </Clause>

      <Clause title="Use of AI Tools">
        <p>
          We use AI tools to help our editors with presentation: clearer search titles and summaries, short answers,
          FAQs, related links and readable structure. These tools never write or change the facts of a notice.
        </p>
        <ul>
          <li>Dates, fees, vacancies, eligibility, and official links come only from the original notification and are never edited by AI</li>
          <li>Every AI-assisted change is checked automatically against the page&apos;s own facts and our content standards before it is used</li>
          <li>Changes to the text of our guides and other articles are reviewed and approved by a member of our editorial team. News on QuickX is the one exception</li>
          <li>Every change is logged and can be reversed</li>
        </ul>
        <p>
          News on QuickX is written by AI tools and published without an editor reading it first. We limit what can go live this way:
        </p>
        <ul>
          <li>An event must be reported by several independent publishers, or by an official body and at least one publisher</li>
          <li>Two separate AI checks compare names, dates, numbers and claims with the reports. A story that fails one of them is not published</li>
          <li>Each story is labelled as written with AI, links to its sources and has a link to report a mistake</li>
          <li>The number of stories a day is limited, and our team can stop publishing or take a story down at any time</li>
        </ul>
      </Clause>

      <Clause title="Corrections Policy">
        <p>
          While we strive for accuracy, errors can occasionally occur. If you spot an error in our content:
        </p>
        <ul>
          <li>Please contact us immediately with the details of the error</li>
          <li>Our editorial team will review the reported error within 24 hours</li>
          <li>If the error is confirmed, we will correct it promptly and note the correction at the bottom of the page</li>
        </ul>
      </Clause>

      <Clause title="User-Generated Content">
        <p>
          Comments and user contributions, if enabled, are monitored for compliance with our community guidelines.
          We reserve the right to remove any content that is spam, offensive, misleading, or violates applicable
          laws. User comments represent the views of the individual and not necessarily those of ChayanJobs.
        </p>
      </Clause>

      <Clause title="Advertising Policy">
        <p>
          ChayanJobs displays advertisements through Google AdSense and Adsterra. Our editorial content is independent of
          advertising interests. We maintain a clear separation between editorial content and advertisements:
        </p>
        <ul>
          <li>Advertisements are clearly labeled and distinguishable from editorial content</li>
          <li>Advertisers have no influence over our editorial decisions or content</li>
          <li>We do not publish paid articles or sponsored content disguised as editorial content</li>
          <li>We comply with Google's ad placement policies and guidelines</li>
        </ul>
      </Clause>

      <Clause title="Contact">
        <p>
          If you have any questions about our Editorial Policy, please{" "}
          <Link href="/contact">contact us</Link>.
        </p>
      </Clause>
    </LegalPaper>
  )
}
