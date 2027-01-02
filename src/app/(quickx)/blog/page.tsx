import type { Metadata } from "next"
import Link from "next/link"
import { AdSlot } from "@/components/ads/AdSlot"
import { NoAds } from "@/components/ads/NoAds"
import { StoryItem } from "@/components/quickx/StoryItem"
import { SubscribeForm } from "@/components/quickx/SubscribeForm"
import { TopicSection } from "@/components/quickx/TopicSection"
import { blogUrl, latestUrl, QUICKX } from "@/lib/quickx/brand"
import { loadFrontPageSafely, type Story } from "@/lib/quickx/stories"
import { absoluteUrl, safeJsonLd } from "@/lib/utils"

export const revalidate = 86400

export const metadata: Metadata = {
  alternates: { canonical: absoluteUrl(blogUrl()), types: { "application/rss+xml": "/rss/blog" } },
}

const WEBSITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: QUICKX.name,
  description: QUICKX.description,
  url: absoluteUrl(blogUrl()),
}

const SECTIONS_BEFORE_MOST_READ = 2
const MIN_RANKED = 3

function LatestList({ stories }: { stories: Story[] }) {
  return (
    <section>
      <div className="qx-section-head">
        <h2>Latest</h2>
        <Link href={latestUrl()}>All latest stories</Link>
      </div>
      <ul className="qx-lines">
        {stories.map((story) => (
          <li key={story.id}>
            <StoryItem story={story} layout="line" />
          </li>
        ))}
      </ul>
    </section>
  )
}

function MostRead({ stories }: { stories: Story[] }) {
  if (stories.length < MIN_RANKED) return null
  return (
    <section className="qx-section qx-well">
      <div className="qx-section-head">
        <h2>Most read</h2>
      </div>
      <ol className="qx-ranking">
        {stories.map((story) => (
          <li key={story.id}>
            <StoryItem story={story} layout="line" />
          </li>
        ))}
      </ol>
    </section>
  )
}

function NothingYet() {
  return (
    <p>
      <NoAds />
      The first stories are on their way. Please check back soon.
    </p>
  )
}

export default async function FrontPage() {
  const { lead, latest, mostRead, sections } = await loadFrontPageSafely()
  return (
    <div className="qx-container qx-main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(WEBSITE_JSON_LD) }} />
      <h1 className="sr-only">
        {QUICKX.name}: {QUICKX.tagline}
      </h1>
      <div className="qx-front">
        {lead ? <StoryItem story={lead} layout="lead" headingLevel="h2" /> : <NothingYet />}
        {latest.length > 0 && <LatestList stories={latest} />}
      </div>
      {sections.slice(0, SECTIONS_BEFORE_MOST_READ).map(({ topic, stories }, index) => (
        <TopicSection key={topic.id} topic={topic} stories={stories} hasFeature={index % 2 === 0} />
      ))}
      <MostRead stories={mostRead} />
      {sections.length > SECTIONS_BEFORE_MOST_READ && <AdSlot position="sections" className="mt-10" />}
      {sections.slice(SECTIONS_BEFORE_MOST_READ).map(({ topic, stories }, index) => (
        <TopicSection key={topic.id} topic={topic} stories={stories} hasFeature={index % 2 === 0} />
      ))}
      <section className="qx-section qx-opens qx-newsletter">
        <div>
          <h2>Get {QUICKX.name} by email</h2>
          <p className="mt-2">New explainers and job updates in one email. You can stop it at any time.</p>
        </div>
        <SubscribeForm />
      </section>
    </div>
  )
}
