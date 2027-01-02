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

const getSyllabus = cache((slug: string) => prisma.syllabus.findUnique({ where: { slug }, include: { department: true, category: true, job: true } }))

export async function generateStaticParams() {
  try {
    const rows = await prisma.syllabus.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 100, select: { slug: true } })
    return rows.map((r) => ({ slug: r.slug }))
  } catch {
    return []
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const syllabus = await getSyllabus(slug)

  if (!syllabus || !isPubliclyVisible(syllabus.moderation)) return { title: "Syllabus Not Found" }

  const baseUrl = getBaseUrl()

  return withSeoOverrides({
    title: cleanTitle(syllabus.title),
    description: `${syllabus.title} - ${syllabus.department.name}${syllabus.subjects ? ` | Subjects: ${syllabus.subjects}` : ""}${syllabus.description ? ` | ${excerpt(stripTemplateText(syllabus.description), 120)}` : ""}`,
    alternates: { canonical: `${baseUrl}/syllabus/${syllabus.slug}` },
    robots: robotsFor(syllabus.moderation),
    twitter: { card: "summary_large_image", title: `${syllabus.title} | ChayanJobs`, description: `${syllabus.department.name} - ${syllabus.subjects ? `Subjects: ${syllabus.subjects}` : "Download syllabus"}` },
  }, "SYLLABUS", syllabus.id)
}

export default async function SyllabusDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  const syllabus = await getSyllabus(slug)

  if (!syllabus) await missingPage(`/syllabus/${slug}`)
  if (!syllabus || !isPubliclyVisible(syllabus.moderation)) notFound()

  const relatedSyllabus = await prisma.syllabus.findMany({
    where: {
      departmentId: syllabus.departmentId,
      id: { not: syllabus.id },
      moderation: "APPROVED",
    },
    take: 4,
    orderBy: { createdAt: "desc" },
    include: { department: true },
  })

  const journey = await getJourney(syllabus.jobId, "syllabus")

  const breadCrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Syllabus", item: `${getBaseUrl()}/syllabus` },
      { "@type": "ListItem", position: 3, name: syllabus.title, item: `${getBaseUrl()}/syllabus/${syllabus.slug}` },
    ],
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      {isThinDocument(syllabus.description) && <NoAds />}
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadCrumbLd) }} />
        <BreadcrumbNav
          segments={[
            { label: "Syllabus", href: "/syllabus" },
            { label: cleanTitle(syllabus.title), href: `/syllabus/${syllabus.slug}` },
          ]}
          className="mb-5"
        />
        <SeoSummary entityType="SYLLABUS" entityId={syllabus.id} />
        <DocumentDetail
          journey={journey}
          kind="syllabus"
          tracking={{ entityType: "SYLLABUS", entityId: syllabus.id }}
          title={syllabus.title}
          department={syllabus.department.name}
          category={syllabus.category.name}
          description={stripTemplateText(syllabus.description)}
          rows={[
            { label: "Department", value: syllabus.department.name },
            { label: "Category", value: syllabus.category.name },
            { label: "Status", value: syllabus.status },
          ]}
          linkRows={syllabus.job ? [{ label: "Related Job", value: syllabus.job.title, href: `/apply/${syllabus.job.slug}` }] : []}
          list={syllabus.subjects
            ? { label: "Subjects / Topics", items: syllabus.subjects.split("\n").map((s) => s.trim()).filter(Boolean) }
            : null}
          downloadUrl={syllabus.pdfUrl}
          downloadLabel="Download Syllabus PDF"
          viewerHref={`/syllabus/${syllabus.slug}/view`}
          bookmarkSyllabusId={syllabus.id}
          publishedAt={syllabus.createdAt.toISOString()}
          officialLinks={syllabus.officialLinks}
          builtAt={new Date().getTime()}
          relatedTitle="Related Syllabus"
          relatedItems={relatedSyllabus.map((rs) => ({
            href: `/syllabus/${rs.slug}`,
            title: rs.title,
            department: rs.department.name,
            meta: rs.subjects ? `${rs.subjects.split("\n")[0].slice(0, 80)}${rs.subjects.includes("\n") ? "…" : ""}` : null,
          }))}
        />

        <SeoFaq entityType="SYLLABUS" entityId={syllabus.id} />
        <RelatedContent kind="syllabus" id={syllabus.id} shownSlugs={relatedSyllabus.map((shown) => shown.slug)} />
        <HelpfulPages kind="syllabus" />
        <DiscussionSection postType="SYLLABUS" postId={syllabus.id} path={`/syllabus/${syllabus.slug}`} />
      </div>
    </div>
  )
}
