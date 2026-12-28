import { cache } from "react"
import { missingPage, withSeoOverrides } from "@/lib/seo/public"
import { AdSlot } from "@/components/ads/AdSlot"
import { NoAds } from "@/components/ads/NoAds"
import { SeoFaq, SeoSummary } from "@/components/seo/SeoExtras"
import { notFound } from "next/navigation"
import Link from "next/link"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { JobDetailContent } from "@/components/jobs/JobDetailContent"
import { DiscussionSection } from "@/components/discussion/DiscussionSection"
import { HelpfulPages } from "@/components/shared/HelpfulPages"
import { RelatedContent } from "@/components/shared/RelatedContent"
import { EntityViewTracker } from "@/components/analytics/EntityViewTracker"
import { formatDate, getBaseUrl, safeJsonLd } from "@/lib/utils"
import "@/app/landing.css"
import { SectionHeader } from "@/components/home/landing/shared"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { cleanTitle } from "@/lib/card-helpers"
import { stripHtmlToText } from "@/lib/blog-prose"
import { getJourney } from "@/lib/doc-journey"
import { isPubliclyVisible, robotsFor } from "@/lib/public-visibility"
import { LiveDaysLeft } from "@/components/shared/DaysLeft"
import { isLongClosedJob, isThinJob } from "@/lib/ingest/quality"
import { isJobOpen } from "@/lib/jobs/open"

export const revalidate = 2592000

const getJob = cache((slug: string) =>
  prisma.job.findUnique({
    where: { slug },
    include: {
      department: true,
      category: true,
      state: true,
      district: true,
      updates: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  })
)

export async function generateStaticParams() {
  try {
    const top = await prisma.jobView.groupBy({
      by: ["jobId"],
      where: { job: { moderation: "APPROVED", status: "ACTIVE" } },
      _sum: { views: true },
      orderBy: { _sum: { views: "desc" } },
      take: 100,
    })
    const jobs = await prisma.job.findMany({ where: { id: { in: top.map((t) => t.jobId) } }, select: { slug: true } })
    return jobs.map((j) => ({ slug: j.slug }))
  } catch {
    return []
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const job = await getJob(slug)

  if (!job || !isPubliclyVisible(job.moderation)) return { title: "Job Not Found" }

  const baseUrl = getBaseUrl()

  return withSeoOverrides({
    title: cleanTitle(job.title),
    // A unique, human-readable description per page beats a templated one (and avoids duplicate meta).
    description: job.summary
      ? job.summary.length > 160 ? `${job.summary.slice(0, 157).replace(/\s+\S*$/, "")}...` : job.summary
      : `${job.title} - ${job.department.name} | ${job.totalVacancies ? `${job.totalVacancies} vacancies` : ""} | Apply before ${job.lastDate ? formatDate(job.lastDate) : "N/A"}`,
    alternates: { canonical: `${baseUrl}/apply/${job.slug}` },
    robots: robotsFor(job.moderation),
    twitter: { card: "summary_large_image", title: `${job.title} | ChayanJobs`, description: `${job.department.name} - ${job.location || "All India"} | ${job.salary || "As per norms"}` },
    openGraph: {
      title: job.title,
      description: `Department: ${job.department.name} | Location: ${job.location || "All India"} | Salary: ${job.salary || "As per norms"}`,
    },
  }, "JOB", job.id)
}

export default async function ApplyJobPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  const job = await getJob(slug)

  if (!job) await missingPage(`/apply/${slug}`)
  if (!job || !isPubliclyVisible(job.moderation)) notFound()

  const relatedJobs = await prisma.job.findMany({
    where: {
      departmentId: job.departmentId,
      id: { not: job.id },
      status: "ACTIVE",
      moderation: "APPROVED",
    },
    take: 4,
    orderBy: { createdAt: "desc" },
    include: { department: true },
  })

  const [viewsAgg, journey] = await Promise.all([
    prisma.jobView.aggregate({ where: { jobId: job.id }, _sum: { views: true } }),
    getJourney(job.id, "notification"),
  ])
  const viewsTotal = viewsAgg._sum.views ?? 0

  const breadCrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Jobs", item: `${getBaseUrl()}/jobs` },
      { "@type": "ListItem", position: 3, name: job.title, item: `${getBaseUrl()}/apply/${job.slug}` },
    ],
  }

  // Google removes sites from job search when JobPosting data stays on closed vacancies.
  const jobPostingLd = isJobOpen(job) && {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: `${job.title} - ${job.department.name}. ${stripHtmlToText(job.education).slice(0, 500)}`,
    datePosted: job.startDate || job.createdAt,
    validThrough: job.lastDate || undefined,
    hiringOrganization: {
      "@type": "Organization",
      name: job.department.name,
    },
    jobLocation: job.location
      ? {
          "@type": "Place",
          address: { "@type": "PostalAddress", addressLocality: job.location },
        }
      : undefined,
    ...(job.totalVacancies ? { numberOfPositions: job.totalVacancies } : {}),
    ...(job.salary ? { baseSalary: { "@type": "MonetaryAmount", value: job.salary } } : {}),
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      {(isThinJob(job) || isLongClosedJob(job)) && <NoAds />}
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadCrumbLd) }} />
      {jobPostingLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jobPostingLd) }} />}

      <BreadcrumbNav
        segments={[
          { label: "Jobs", href: "/jobs" },
          { label: cleanTitle(job.title), href: `/apply/${job.slug}` },
        ]}
        className="mb-5"
      />
      <SeoSummary entityType="JOB" entityId={job.id} />
      <JobDetailContent
        jobId={job.id}
        title={job.title}
        department={job.department.name}
        departmentId={job.department.id}
        category={{ id: job.category.id, name: job.category.name }}
        jobLevel={job.jobLevel}
        state={job.state ? { id: job.state.id, name: job.state.name, slug: job.state.slug } : null}
        district={job.district ? { id: job.district.id, name: job.district.name, slug: job.district.slug } : null}
        status={job.status}
        advertisementNo={job.advertisementNo}
        totalVacancies={job.totalVacancies}
        salary={job.salary}
        location={job.location}
        ageLimit={job.ageLimit}
        ageRelaxation={job.ageRelaxation}
        education={job.education}
        selectionProcess={job.selectionProcess}
        applicationFee={job.applicationFee}
        importantDates={job.importantDates as Record<string, string> | null}
        documentsRequired={job.documentsRequired}
        howToApply={job.howToApply}
        officialNotification={job.officialNotification}
        officialWebsite={job.officialWebsite}
        applyLink={job.applyLink}
        applyMode={job.applyMode}
        applicationEmail={job.applicationEmail}
        officialLinks={job.officialLinks}
        vacancyDetails={job.vacancyDetails}
        builtAt={new Date().getTime()}
        updates={job.updates.map((update) => ({ id: update.id, summary: update.summary, date: update.createdAt.toISOString() }))}
        experience={job.experience}
        startDate={job.startDate?.toISOString() || null}
        lastDate={job.lastDate?.toISOString() || null}
        slug={job.slug}
        updatedAt={job.updatedAt?.toISOString() || null}
        viewsTotal={viewsTotal}
        journey={journey}
        summary={job.summary}
      />
      <EntityViewTracker entityType="JOB" entityId={job.id} />

      <SeoFaq entityType="JOB" entityId={job.id} />
      <AdSlot position="end" className="my-10" />
      <RelatedContent kind="job" id={job.id} shownSlugs={relatedJobs.map((shown) => shown.slug)} />
      <HelpfulPages kind="job" />
      <DiscussionSection postType="JOB" postId={job.id} path={`/apply/${job.slug}`} />
      {relatedJobs.length > 0 && (
        <section className="mt-14">
          <SectionHeader title={`More from ${job.department.name}`} href={`/jobs?departmentId=${job.departmentId}`} linkLabel="See all" />
          <ul className="grid gap-3 sm:grid-cols-2">
            {relatedJobs.map((rj) => (
              <li key={rj.id} className="min-w-0">
                <Link prefetch={false} href={`/apply/${rj.slug}`} className="cj-card cj-card-link flex h-full items-start gap-3.5 p-4">
                  <CompanyLogo name={rj.department.name} />
                  <span className="min-w-0 flex-1">
                    <span className="cj-h3 line-clamp-2 text-foreground">{cleanTitle(rj.title)}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {[
                        rj.totalVacancies ? `${rj.totalVacancies.toLocaleString("en-IN")} posts` : null,
                        rj.lastDate ? `Last date ${formatDate(rj.lastDate)}` : null,
                        rj.location,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <LiveDaysLeft date={rj.lastDate?.toISOString() ?? null} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </div>
  )
}
