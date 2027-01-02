import type { Metadata } from "next"
import Link from "next/link"
import { PageHead } from "@/components/quickx/PageHead"
import { siteConfig } from "@/lib/constants"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"
import { pageMetadata } from "@/lib/quickx/metadata"

const TITLE = `About ${QUICKX.name}`

export const metadata: Metadata = pageMetadata({ title: TITLE, description: QUICKX.description, path: blogUrl("/about") })

export default function AboutPage() {
  return (
    <div className="qx-container qx-main">
      <PageHead title={TITLE} text={QUICKX.description} trail={[{ label: TITLE, href: blogUrl("/about") }]} />
      <div className="qx-prose qx-measure">
        <h2>Who publishes it</h2>
        <p>
          {QUICKX.name} is published by <Link href="/">{siteConfig.name}</Link>, which lists government and private jobs in India. Job notices, results and admit cards stay on {siteConfig.name}. {QUICKX.name} explains
          the subjects around them: exams, work, money, technology and daily life.
        </p>
        <h2>How articles are made</h2>
        <p>We start from official sources and name them. We use AI tools to help us write and edit. An article explains a subject in general, so check the official source before you act on a date, a fee or a rule.</p>
        <p>
          Our <Link href="/editorial-policy">editorial policy</Link> has the full rules.
        </p>
        <h2 id="news">How news is made</h2>
        <p>
          News stories carry the label &quot;Written with AI, checked against sources&quot;. AI tools pick events that several publishers or an official body report, write an explanation in our own words, and compare every name, date and
          number with the reports. A story that fails this check is not published. No editor reads the story before it goes live, so each one names its sources and has a link to report a mistake.
        </p>
        <h2 id="corrections">Corrections</h2>
        <p>
          If something is wrong, write to <a href={`mailto:${QUICKX.email}`}>{QUICKX.email}</a> with the link of the article and the line that is wrong. We check every report. When you are right, we fix the article and say so on the page.
        </p>
        <h2>Ads</h2>
        <p>Ads pay for {QUICKX.name}. They are always labelled, and advertisers have no say in what we write.</p>
      </div>
    </div>
  )
}
