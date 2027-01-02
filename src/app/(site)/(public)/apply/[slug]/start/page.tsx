import { cache } from "react"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { ApplicationShell } from "@/components/apply/ApplicationShell"
import type { ApplicationInfoRow } from "@/components/apply/application-types"
import { formatDate } from "@/lib/utils"
import { getExternalHostname } from "@/lib/apply-room"
import { onlineApplyUrl } from "@/lib/links/apply-action"
import { parseOfficialLinks } from "@/lib/links/official-links"
import { isPubliclyVisible } from "@/lib/public-visibility"

interface Props {
  params: Promise<{ slug: string }>
}

export const revalidate = 2592000

const getJob = cache((slug: string) => prisma.job.findUnique({ where: { slug }, include: { department: true } }))

export function generateStaticParams(): { slug: string }[] {
  return []
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const job = await getJob(slug)
  if (!job || !isPubliclyVisible(job.moderation)) return { title: "Apply | ChayanJobs" }
  return {
    title: `Apply: ${job.title} | ChayanJobs`,
    description: `Apply for ${job.title} on the original official website, opened inside ChayanJobs.`,
    robots: { index: false, follow: true },
  }
}

/**
 * Government jobs - unified Application Mode.
 * Opens only the exact application page; anything else belongs on the job page.
 */
export default async function ApplyStartPage({ params }: Props) {
  const { slug } = await params
  const job = await getJob(slug)

  if (!job || !isPubliclyVisible(job.moderation)) notFound()

  const targetUrl = onlineApplyUrl({ applyMode: job.applyMode, applyLink: job.applyLink, officialLinks: parseOfficialLinks(job.officialLinks) })
  if (!targetUrl) redirect(`/apply/${job.slug}`)

  const hostname = getExternalHostname(targetUrl)
  const deadlineLabel = job.lastDate ? formatDate(job.lastDate) : null

  const infoRows: ApplicationInfoRow[] = [
    { label: "Department", value: job.department.name },
    ...(job.advertisementNo
      ? [{ label: "Advertisement No.", value: job.advertisementNo }]
      : []),
    ...(job.totalVacancies
      ? [{ label: "Total vacancies", value: job.totalVacancies.toLocaleString("en-IN") }]
      : []),
    ...(job.location ? [{ label: "Location", value: job.location }] : []),
    ...(job.applicationFee ? [{ label: "Application fee", value: job.applicationFee }] : []),
    { label: "Official source", value: hostname },
  ]

  return (
    <ApplicationShell
      type="government"
      jobId={job.id}
      slug={job.slug}
      title={job.title}
      organization={job.department.name}
      officialUrl={targetUrl}
      leaveWhenBlocked
      hostname={hostname}
      deadlineLabel={deadlineLabel}
      updatedLabel={job.updatedAt ? formatDate(job.updatedAt) : null}
      sourceLabel="Government Portal"
      backHref={`/apply/${job.slug}`}
      backLabel="Back"
      infoRows={infoRows}
    />
  )
}
