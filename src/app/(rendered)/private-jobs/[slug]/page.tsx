import { cache } from "react"
import { missingPage, withSeoOverrides } from "@/lib/seo/public"
import { AdSlot } from "@/components/ads/AdSlot"
import { NoAds } from "@/components/ads/NoAds"
import { SeoFaq, SeoSummary } from "@/components/seo/SeoExtras"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { PrivateJobDetail } from "./private-job-detail"
import { EntityViewTracker } from "@/components/analytics/EntityViewTracker"
import { DiscussionSection } from "@/components/discussion/DiscussionSection"
import { HelpfulPages } from "@/components/shared/HelpfulPages"
import { RelatedContent } from "@/components/shared/RelatedContent"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { getBaseUrl, safeJsonLd } from "@/lib/utils"
import "@/app/landing.css"
import { isPubliclyVisible } from "@/lib/public-visibility"
import { isCopiedPrivateJob, isIndexablePrivateJob } from "@/lib/private-jobs/indexing"
import { RelatedPrivateJobs } from "@/components/private/RelatedPrivateJobs"
import { buildPrivateJobPostingLd } from "@/lib/private-jobs/seo"
import { cleanJobDescription } from "@/lib/private-jobs/description"

interface Props {
  params: Promise<{ slug: string }>
}

/** One query per request, shared by generateMetadata and the page. */
const getJob = cache((slug: string) =>
  prisma.privateJob.findUnique({
    where: { slug },
    include: { company: true },
  })
)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const job = await getJob(slug)

  if (!job || !isPubliclyVisible(job.moderation)) return { title: "Not Found" }

  const baseUrl = getBaseUrl()

  return withSeoOverrides({
    title: `${job.title} - ${job.company.name}`,
    description: `Apply for ${job.title} at ${job.company.name}. ${job.location ? `Location: ${job.location}.` : ""} ${job.salary ? `Salary: ${job.salary}.` : ""}`,
    alternates: { canonical: `${baseUrl}/private-jobs/${job.slug}` },
    // Closed and unreviewed postings stay out of search indexes.
    robots: isIndexablePrivateJob(job) ? undefined : { index: false, follow: true },
    twitter: { card: "summary_large_image", title: `${job.title} at ${job.company.name} | ChayanJobs`, description: `${job.company.name} - ${job.location || "India"} | ${job.salary || "As per company"}` },
    openGraph: {
      title: `${job.title} - ${job.company.name}`,
      description: `Company: ${job.company.name} | Location: ${job.location || "India"} | Salary: ${job.salary || "As per company"}`,
    },
  }, "PRIVATE_JOB", job.id)
}

// Tens of thousands of pages that are mostly opened once, by a crawler. Storing each one (ISR) costs
// far more than rendering it, so they live only in the CDN cache: see PRIVATE_JOB_CDN_CACHE in next.config.ts.
// This route group has no loading.tsx on purpose: a loading screen is sent with status 200 before the job is
// looked up, so missing jobs could no longer answer 404 and renamed ones could not redirect.
export const dynamic = "force-dynamic"

export default async function PrivateJobPage({ params }: Props) {
  const { slug } = await params
  const job = await getJob(slug)

  if (!job) await missingPage(`/private-jobs/${slug}`)
  if (!job || !isPubliclyVisible(job.moderation)) notFound()

  const relatedJobs = await prisma.privateJob.findMany({
    where: {
      companyId: job.companyId,
      id: { not: job.id },
      status: "ACTIVE",
      moderation: "APPROVED",
    },
    take: 4,
    orderBy: { createdAt: "desc" },
    include: { company: true },
  })

  const fallbackRelated =
    relatedJobs.length > 0
      ? []
      : await prisma.privateJob.findMany({
          where: { id: { not: job.id }, status: "ACTIVE", moderation: "APPROVED" },
          take: 4,
          orderBy: { createdAt: "desc" },
          include: { company: true },
        })

  const related = relatedJobs.length > 0 ? relatedJobs : fallbackRelated

  const jsonLd = job.status === "ACTIVE" && job.moderation === "APPROVED" ? buildPrivateJobPostingLd(job, getBaseUrl()) : null

  return (
    <div className="cj-home cj-soft text-foreground">
      {isCopiedPrivateJob(job) && <NoAds />}
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />}
      <BreadcrumbNav
        segments={[
          { label: "Private jobs", href: "/private-jobs" },
          { label: job.title, href: `/private-jobs/${job.slug}` },
        ]}
        className="mb-5"
      />
      <SeoSummary entityType="PRIVATE_JOB" entityId={job.id} />

      {/* Description cleaned on the server: pasted HTML source / <style> designs never reach the browser. */}
      <PrivateJobDetail builtAt={new Date().getTime()} job={JSON.parse(JSON.stringify({ ...job, description: cleanJobDescription(job.description) }))} />
      <EntityViewTracker entityType="PRIVATE_JOB" entityId={job.id} />

      <SeoFaq entityType="PRIVATE_JOB" entityId={job.id} />
      <AdSlot position="end" className="my-10" />
      <RelatedContent kind="private_job" id={job.id} shownSlugs={related.map((shown) => shown.slug)} />
      <HelpfulPages kind="private_job" />
      <DiscussionSection postType="PRIVATE_JOB" postId={job.id} path={`/private-jobs/${job.slug}`} />

      <RelatedPrivateJobs
        title={relatedJobs.length > 0 ? `More jobs at ${job.company.name}` : "More private jobs"}
        jobs={related.map((r) => ({
          id: r.id,
          title: r.title,
          slug: r.slug,
          type: r.type,
          location: r.location,
          country: r.country,
          city: r.city,
          lastDate: r.lastDate?.toISOString() ?? null,
          company: { name: r.company.name, logo: r.company.logo },
        }))}
      />
      </div>
    </div>
  )
}
