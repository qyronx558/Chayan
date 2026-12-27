import { cache } from "react"
import { missingPage, withSeoOverrides } from "@/lib/seo/public"
import { SeoFaq, SeoSummary } from "@/components/seo/SeoExtras"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { formatDate, getBaseUrl, safeJsonLd } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { getJourney } from "@/lib/doc-journey"
import { DocumentDetail } from "@/components/documents/DocumentDetail"
import { DiscussionSection } from "@/components/discussion/DiscussionSection"
import { HelpfulPages } from "@/components/shared/HelpfulPages"
import { RelatedContent } from "@/components/shared/RelatedContent"
import { isPubliclyVisible, robotsFor } from "@/lib/public-visibility"
import { NoAds } from "@/components/ads/NoAds"
import { excerpt, isThinDocument, stripTemplateText } from "@/lib/content/document-text"
import "@/app/landing.css"

export const revalidate = 2592000

const getResult = cache((slug: string) => prisma.result.findUnique({ where: { slug }, include: { department: true, category: true, job: true } }))

export async function generateStaticParams() {
  try {
    const rows = await prisma.result.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 100, select: { slug: true } })
    return rows.map((r) => ({ slug: r.slug }))
  } catch {
    return []
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const result = await getResult(slug)

  if (!result || !isPubliclyVisible(result.moderation)) return { title: "Result Not Found" }

  const baseUrl = getBaseUrl()

  return withSeoOverrides({
    title: cleanTitle(result.title),
    description: `${result.title} - ${result.department.name}${result.resultDate ? ` | Result Date: ${formatDate(result.resultDate)}` : ""}${result.description ? ` | ${excerpt(stripTemplateText(result.description), 120)}` : ""}`,
    alternates: { canonical: `${baseUrl}/result/${result.slug}` },
    robots: robotsFor(result.moderation),
    twitter: { card: "summary_large_image", title: `${result.title} | ChayanJobs`, description: `${result.department.name} - ${result.resultDate ? `Result: ${formatDate(result.resultDate)}` : ""}` },
  }, "RESULT", result.id)
}

export default async function ResultDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  const result = await getResult(slug)

  if (!result) await missingPage(`/result/${slug}`)
  if (!result || !isPubliclyVisible(result.moderation)) notFound()

  const relatedResults = await prisma.result.findMany({
    where: {
      departmentId: result.departmentId,
      id: { not: result.id },
      moderation: "APPROVED",
    },
    take: 4,
    orderBy: { createdAt: "desc" },
    include: { department: true },
  })

  const journey = await getJourney(result.jobId, "result")

  const breadCrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Results", item: `${getBaseUrl()}/results` },
      { "@type": "ListItem", position: 3, name: result.title, item: `${getBaseUrl()}/result/${result.slug}` },
    ],
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: result.title,
    description: excerpt(stripTemplateText(result.description)) || result.title,
    datePublished: result.createdAt,
    publisher: { "@type": "Organization", name: result.department.name },
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      {isThinDocument(result.description) && <NoAds />}
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadCrumbLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

        <BreadcrumbNav
          segments={[
            { label: "Results", href: "/results" },
            { label: cleanTitle(result.title), href: `/result/${result.slug}` },
          ]}
          className="mb-5"
        />
        <SeoSummary entityType="RESULT" entityId={result.id} />
        <DocumentDetail
          journey={journey}
          kind="result"
          tracking={{ entityType: "RESULT", entityId: result.id }}
          title={result.title}
          department={result.department.name}
          category={result.category.name}
          description={stripTemplateText(result.description)}
          rows={[
            { label: "Result Date", value: result.resultDate ? formatDate(result.resultDate) : null },
            { label: "Department", value: result.department.name },
            { label: "Category", value: result.category.name },
            { label: "Status", value: result.status },
          ]}
          linkRows={result.job ? [{ label: "Related Job", value: result.job.title, href: `/apply/${result.job.slug}` }] : []}
          downloadUrl={result.pdfUrl}
          downloadLabel="Download Result PDF"
          viewerHref={`/result/${result.slug}/view`}
          bookmarkId={{ type: "result", id: result.id }}
          followJob={result.job && { id: result.job.id, title: result.job.title, slug: result.job.slug }}
          primaryDate={result.resultDate ? result.resultDate.toISOString() : null}
          primaryDateLabel="Result declared"
          primaryDateMode="since"
          publishedAt={result.createdAt.toISOString()}
          officialLinks={result.officialLinks}
          builtAt={new Date().getTime()}
          relatedTitle="Related Results"
          relatedItems={relatedResults.map((rr) => ({
            href: `/result/${rr.slug}`,
            title: rr.title,
            department: rr.department.name,
            meta: rr.resultDate ? `Result Date: ${formatDate(rr.resultDate)}` : null,
          }))}
        />

        <SeoFaq entityType="RESULT" entityId={result.id} />
        <RelatedContent kind="result" id={result.id} shownSlugs={relatedResults.map((shown) => shown.slug)} />
        <HelpfulPages kind="result" />
        <DiscussionSection postType="RESULT" postId={result.id} path={`/result/${result.slug}`} />
      </div>
    </div>
  )
}
