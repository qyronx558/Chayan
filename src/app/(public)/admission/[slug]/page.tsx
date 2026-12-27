import { cache } from "react"
import { missingPage, withSeoOverrides } from "@/lib/seo/public"
import { SeoFaq, SeoSummary } from "@/components/seo/SeoExtras"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { formatDate, getBaseUrl, safeJsonLd } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { DocumentDetail } from "@/components/documents/DocumentDetail"
import { DiscussionSection } from "@/components/discussion/DiscussionSection"
import { HelpfulPages } from "@/components/shared/HelpfulPages"
import { RelatedContent } from "@/components/shared/RelatedContent"
import { isPubliclyVisible, robotsFor } from "@/lib/public-visibility"
import { NoAds } from "@/components/ads/NoAds"
import { isThinDocument, stripTemplateText } from "@/lib/content/document-text"
import "@/app/landing.css"

export const revalidate = 2592000

const getAdmission = cache((slug: string) => prisma.admission.findUnique({ where: { slug }, include: { department: true, category: true } }))

export async function generateStaticParams() {
  try {
    const rows = await prisma.admission.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 100, select: { slug: true } })
    return rows.map((r) => ({ slug: r.slug }))
  } catch {
    return []
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const admission = await getAdmission(slug)

  if (!admission || !isPubliclyVisible(admission.moderation)) return { title: "Admission Not Found" }

  const baseUrl = getBaseUrl()

  return withSeoOverrides({
    title: cleanTitle(admission.title),
    description: `${admission.title} - ${admission.department.name}${admission.startDate ? ` | Apply from: ${formatDate(admission.startDate)}` : ""}${admission.lastDate ? ` to ${formatDate(admission.lastDate)}` : ""}`,
    alternates: { canonical: `${baseUrl}/admission/${admission.slug}` },
    robots: robotsFor(admission.moderation),
    twitter: { card: "summary_large_image", title: `${admission.title} | ChayanJobs`, description: `${admission.department.name} - ${admission.lastDate ? `Last date: ${formatDate(admission.lastDate)}` : ""}` },
  }, "ADMISSION", admission.id)
}

export default async function AdmissionDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  const admission = await getAdmission(slug)

  if (!admission) await missingPage(`/admission/${slug}`)
  if (!admission || !isPubliclyVisible(admission.moderation)) notFound()

  const relatedAdmissions = await prisma.admission.findMany({
    where: {
      departmentId: admission.departmentId,
      id: { not: admission.id },
      moderation: "APPROVED",
    },
    take: 4,
    orderBy: { createdAt: "desc" },
    include: { department: true },
  })

  const breadCrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Admissions", item: `${getBaseUrl()}/admissions` },
      { "@type": "ListItem", position: 3, name: admission.title, item: `${getBaseUrl()}/admission/${admission.slug}` },
    ],
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      {isThinDocument(admission.description) && <NoAds />}
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadCrumbLd) }} />
        <BreadcrumbNav
          segments={[
            { label: "Admissions", href: "/admissions" },
            { label: cleanTitle(admission.title), href: `/admission/${admission.slug}` },
          ]}
          className="mb-5"
        />
        <SeoSummary entityType="ADMISSION" entityId={admission.id} />
        <DocumentDetail
          kind="admission"
          tracking={{ entityType: "ADMISSION", entityId: admission.id }}
          title={admission.title}
          department={admission.department.name}
          category={admission.category.name}
          description={stripTemplateText(admission.description)}
          rows={[
            { label: "Start Date", value: admission.startDate ? formatDate(admission.startDate) : null },
            { label: "Last Date", value: admission.lastDate ? formatDate(admission.lastDate) : null },
            { label: "Application Fee", value: admission.applicationFee },
            { label: "Department", value: admission.department.name },
            { label: "Category", value: admission.category.name },
            { label: "Status", value: admission.status },
          ]}
          downloadUrl={admission.pdfUrl}
          downloadLabel="Download Notification PDF"
          viewerHref={`/admission/${admission.slug}/view`}
          countdownDate={admission.lastDate ? admission.lastDate.toISOString() : null}
          countdownLabel="Last Date to Apply"
          application={{ type: "admission", id: admission.id }}
          primaryDate={admission.lastDate ? admission.lastDate.toISOString() : null}
          primaryDateLabel="Last date to apply"
          primaryDateMode="countdown"
          windowStart={admission.startDate ? admission.startDate.toISOString() : null}
          publishedAt={admission.createdAt.toISOString()}
          officialLinks={admission.officialLinks}
          builtAt={new Date().getTime()}
          relatedTitle="Related Admissions"
          relatedItems={relatedAdmissions.map((ra) => ({
            href: `/admission/${ra.slug}`,
            title: ra.title,
            department: ra.department.name,
            meta: ra.lastDate ? `Last Date: ${formatDate(ra.lastDate)}` : null,
          }))}
        />

        <SeoFaq entityType="ADMISSION" entityId={admission.id} />
        <RelatedContent kind="admission" id={admission.id} shownSlugs={relatedAdmissions.map((shown) => shown.slug)} />
        <HelpfulPages kind="admission" />
        <DiscussionSection postType="ADMISSION" postId={admission.id} path={`/admission/${admission.slug}`} />
      </div>
    </div>
  )
}
