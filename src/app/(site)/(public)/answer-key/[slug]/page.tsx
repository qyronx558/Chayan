import { cache } from "react"
import { missingPage, withSeoOverrides } from "@/lib/seo/public"
import { SeoFaq, SeoSummary } from "@/components/seo/SeoExtras"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { getBaseUrl, safeJsonLd } from "@/lib/utils"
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

const getAnswerKey = cache((slug: string) => prisma.answerKey.findUnique({ where: { slug }, include: { department: true, category: true, job: true } }))

export async function generateStaticParams() {
  try {
    const rows = await prisma.answerKey.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 100, select: { slug: true } })
    return rows.map((r) => ({ slug: r.slug }))
  } catch {
    return []
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const answerKey = await getAnswerKey(slug)

  if (!answerKey || !isPubliclyVisible(answerKey.moderation)) return { title: "Answer Key Not Found" }

  const baseUrl = getBaseUrl()

  return withSeoOverrides({
    title: cleanTitle(answerKey.title),
    description: `${answerKey.title} - ${answerKey.department.name}${answerKey.description ? ` | ${excerpt(stripTemplateText(answerKey.description), 120)}` : ""}`,
    alternates: { canonical: `${baseUrl}/answer-key/${answerKey.slug}` },
    robots: robotsFor(answerKey.moderation),
    twitter: { card: "summary_large_image", title: `${answerKey.title} | ChayanJobs`, description: `${answerKey.department.name} - Download answer key` },
  }, "ANSWER_KEY", answerKey.id)
}

export default async function AnswerKeyDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  const answerKey = await getAnswerKey(slug)

  if (!answerKey) await missingPage(`/answer-key/${slug}`)
  if (!answerKey || !isPubliclyVisible(answerKey.moderation)) notFound()

  const relatedKeys = await prisma.answerKey.findMany({
    where: {
      departmentId: answerKey.departmentId,
      id: { not: answerKey.id },
      moderation: "APPROVED",
    },
    take: 4,
    orderBy: { createdAt: "desc" },
    include: { department: true },
  })

  const journey = await getJourney(answerKey.jobId, "answer-key")

  const breadCrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Answer Keys", item: `${getBaseUrl()}/answer-keys` },
      { "@type": "ListItem", position: 3, name: answerKey.title, item: `${getBaseUrl()}/answer-key/${answerKey.slug}` },
    ],
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      {isThinDocument(answerKey.description) && <NoAds />}
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadCrumbLd) }} />
        <BreadcrumbNav
          segments={[
            { label: "Answer Keys", href: "/answer-keys" },
            { label: cleanTitle(answerKey.title), href: `/answer-key/${answerKey.slug}` },
          ]}
          className="mb-5"
        />
        <SeoSummary entityType="ANSWER_KEY" entityId={answerKey.id} />
        <DocumentDetail
          journey={journey}
          kind="answer-key"
          tracking={{ entityType: "ANSWER_KEY", entityId: answerKey.id }}
          title={answerKey.title}
          department={answerKey.department.name}
          category={answerKey.category.name}
          description={stripTemplateText(answerKey.description)}
          rows={[
            { label: "Department", value: answerKey.department.name },
            { label: "Category", value: answerKey.category.name },
            { label: "Status", value: answerKey.status },
          ]}
          linkRows={answerKey.job ? [{ label: "Related Job", value: answerKey.job.title, href: `/apply/${answerKey.job.slug}` }] : []}
          downloadUrl={answerKey.pdfUrl}
          downloadLabel="Download Answer Key PDF"
          viewerHref={`/answer-key/${answerKey.slug}/view`}
          followJob={answerKey.job && { id: answerKey.job.id, title: answerKey.job.title, slug: answerKey.job.slug }}
          publishedAt={answerKey.createdAt.toISOString()}
          officialLinks={answerKey.officialLinks}
          builtAt={new Date().getTime()}
          relatedTitle="Related Answer Keys"
          relatedItems={relatedKeys.map((rk) => ({
            href: `/answer-key/${rk.slug}`,
            title: rk.title,
            department: rk.department.name,
            meta: rk.status || null,
          }))}
        />

        <SeoFaq entityType="ANSWER_KEY" entityId={answerKey.id} />
        <RelatedContent kind="answer_key" id={answerKey.id} shownSlugs={relatedKeys.map((shown) => shown.slug)} />
        <HelpfulPages kind="answer_key" />
        <DiscussionSection postType="ANSWER_KEY" postId={answerKey.id} path={`/answer-key/${answerKey.slug}`} />
      </div>
    </div>
  )
}
