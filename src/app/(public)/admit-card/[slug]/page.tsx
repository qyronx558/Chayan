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

const getAdmitCard = cache((slug: string) => prisma.admitCard.findUnique({ where: { slug }, include: { department: true, category: true, job: true } }))

export async function generateStaticParams() {
  try {
    const rows = await prisma.admitCard.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 100, select: { slug: true } })
    return rows.map((r) => ({ slug: r.slug }))
  } catch {
    return []
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const admitCard = await getAdmitCard(slug)

  if (!admitCard || !isPubliclyVisible(admitCard.moderation)) return { title: "Admit Card Not Found" }

  const baseUrl = getBaseUrl()

  return withSeoOverrides({
    title: cleanTitle(admitCard.title),
    description: `${admitCard.title} - ${admitCard.department.name}${admitCard.examDate ? ` | Exam Date: ${formatDate(admitCard.examDate)}` : ""}${admitCard.description ? ` | ${excerpt(stripTemplateText(admitCard.description), 120)}` : ""}`,
    alternates: { canonical: `${baseUrl}/admit-card/${admitCard.slug}` },
    robots: robotsFor(admitCard.moderation),
    twitter: { card: "summary_large_image", title: `${admitCard.title} | ChayanJobs`, description: `${admitCard.department.name}${admitCard.examDate ? ` - Exam: ${formatDate(admitCard.examDate)}` : ""}` },
  }, "ADMIT_CARD", admitCard.id)
}

export default async function AdmitCardDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  const admitCard = await getAdmitCard(slug)

  if (!admitCard) await missingPage(`/admit-card/${slug}`)
  if (!admitCard || !isPubliclyVisible(admitCard.moderation)) notFound()

  const relatedCards = await prisma.admitCard.findMany({
    where: {
      departmentId: admitCard.departmentId,
      id: { not: admitCard.id },
      moderation: "APPROVED",
    },
    take: 4,
    orderBy: { createdAt: "desc" },
    include: { department: true },
  })

  const journey = await getJourney(admitCard.jobId, "admit-card")

  const breadCrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Admit Cards", item: `${getBaseUrl()}/admit-cards` },
      { "@type": "ListItem", position: 3, name: admitCard.title, item: `${getBaseUrl()}/admit-card/${admitCard.slug}` },
    ],
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      {isThinDocument(admitCard.description) && <NoAds />}
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadCrumbLd) }} />
        <BreadcrumbNav
          segments={[
            { label: "Admit Cards", href: "/admit-cards" },
            { label: cleanTitle(admitCard.title), href: `/admit-card/${admitCard.slug}` },
          ]}
          className="mb-5"
        />
        <SeoSummary entityType="ADMIT_CARD" entityId={admitCard.id} />
        <DocumentDetail
          journey={journey}
          kind="admit-card"
          tracking={{ entityType: "ADMIT_CARD", entityId: admitCard.id }}
          title={admitCard.title}
          department={admitCard.department.name}
          category={admitCard.category.name}
          description={stripTemplateText(admitCard.description)}
          rows={[
            { label: "Exam Date", value: admitCard.examDate ? formatDate(admitCard.examDate) : null },
            { label: "Department", value: admitCard.department.name },
            { label: "Category", value: admitCard.category.name },
            { label: "Status", value: admitCard.status },
          ]}
          linkRows={admitCard.job ? [{ label: "Related Job", value: admitCard.job.title, href: `/apply/${admitCard.job.slug}` }] : []}
          downloadUrl={admitCard.downloadUrl}
          downloadLabel="Download Admit Card"
          viewerHref={`/admit-card/${admitCard.slug}/view`}
          countdownDate={admitCard.examDate ? admitCard.examDate.toISOString() : null}
          countdownLabel="Exam Date"
          bookmarkId={{ type: "admit-card", id: admitCard.id }}
          followJob={admitCard.job && { id: admitCard.job.id, title: admitCard.job.title, slug: admitCard.job.slug }}
          primaryDate={admitCard.examDate ? admitCard.examDate.toISOString() : null}
          primaryDateLabel="Exam date"
          primaryDateMode="countdown"
          publishedAt={admitCard.createdAt.toISOString()}
          officialLinks={admitCard.officialLinks}
          builtAt={new Date().getTime()}
          relatedTitle="Related Admit Cards"
          relatedItems={relatedCards.map((rc) => ({
            href: `/admit-card/${rc.slug}`,
            title: rc.title,
            department: rc.department.name,
            meta: rc.examDate ? `Exam Date: ${formatDate(rc.examDate)}` : null,
          }))}
        />

        <SeoFaq entityType="ADMIT_CARD" entityId={admitCard.id} />
        <RelatedContent kind="admit_card" id={admitCard.id} shownSlugs={relatedCards.map((shown) => shown.slug)} />
        <HelpfulPages kind="admit_card" />
        <DiscussionSection postType="ADMIT_CARD" postId={admitCard.id} path={`/admit-card/${admitCard.slug}`} />
      </div>
    </div>
  )
}
