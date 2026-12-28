import "@/app/landing.css"
import Link from "next/link"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { ArrowLeft } from "lucide-react"
import { getBaseUrl, safeJsonLd } from "@/lib/utils"
import { districtPagePath, statePagePath } from "@/lib/locations"
import { getDistrictBySlugs, hasDistrictJobs } from "@/lib/location-pages"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { JobsClient } from "../../../jobs-client"
import { ListingPage } from "@/components/listing/ListingPage"
import { NoAds } from "@/components/ads/NoAds"

export const revalidate = 604800

export function generateStaticParams(): Record<string, string>[] {
  return []
}

type Props = { params: Promise<{ stateSlug: string; districtSlug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { stateSlug, districtSlug } = await params
  const district = await getDistrictBySlugs(stateSlug, districtSlug)
  if (!district) return { title: "District not found" }
  const { state } = district
  const title = `Government Jobs in ${district.name}, ${state.name} — Chayan Jobs`
  const description = `Latest government jobs for ${district.name} district, ${state.name}: district-level vacancies (Zilla Parishad, Anganwadi, district court and more), ${state.name} state jobs and central government jobs.`
  const url = `${getBaseUrl()}${districtPagePath(state.slug, district.slug)}`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default async function DistrictJobsPage({ params }: Props) {
  const { stateSlug, districtSlug } = await params
  const district = await getDistrictBySlugs(stateSlug, districtSlug)
  if (!district) notFound()
  const { state } = district

  const base = getBaseUrl()
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: base },
      { "@type": "ListItem", position: 2, name: "Jobs by state", item: `${base}/jobs/states` },
      { "@type": "ListItem", position: 3, name: state.name, item: `${base}${statePagePath(state.slug)}` },
      { "@type": "ListItem", position: 4, name: district.name, item: `${base}${districtPagePath(state.slug, district.slug)}` },
    ],
  }

  const hasOwnJobs = await hasDistrictJobs(district.id)
  const heading = `Government Jobs in ${district.name}, ${state.name}`
  const intro = `Jobs open to candidates from ${district.name}: district-level vacancies, ${state.name} state jobs, and central government jobs open to all of India.`

  return (
    <div className="cj-home cj-soft text-foreground">
      {!hasOwnJobs && <NoAds />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbLd) }} />
      <div className="cj-container pt-5 sm:pt-8">
        <BreadcrumbNav
          segments={[
            { label: "Jobs by state", href: "/jobs/states" },
            { label: state.name, href: statePagePath(state.slug) },
            { label: district.name, href: districtPagePath(state.slug, district.slug) },
          ]}
        />
      </div>

      <ListingPage kind="jobs" heading={heading} intro={intro} filters={{ eligibleState: state.slug, eligibleDistrict: district.slug, sort: "latest" }}>
        <JobsClient
          preset={{
            eligibleState: state.slug,
            eligibleDistrict: district.slug,
            heading,
            intro,
          }}
        />
      </ListingPage>

      <div className="cj-container pb-16">
        <Link prefetch={false} href={statePagePath(state.slug)} className="cj-btn cj-btn-outline">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          All districts in {state.name}
        </Link>
      </div>
    </div>
  )
}
