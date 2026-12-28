import type { FeaturedItem, Prisma } from "@prisma/client"
import type { FeaturedSlideItem } from "@/components/featured/FeaturedSlideView"
import { cleanTitle, getOrgAlias } from "@/lib/card-helpers"
import { prisma } from "@/lib/prisma"

export const MIN_HOME_FEATURED = 12

const DAY_MS = 86_400_000

const JOB_CARD_SELECT = {
  id: true,
  title: true,
  slug: true,
  department: { select: { name: true } },
} satisfies Prisma.JobSelect

type JobCard = Prisma.JobGetPayload<{ select: typeof JOB_CARD_SELECT }>

/** The editors' picks, topped up with the biggest open government jobs. */
export async function findHomeFeatured(now: Date = new Date()): Promise<FeaturedSlideItem[]> {
  const picks = await findLiveFeaturedItems(now)
  const missing = MIN_HOME_FEATURED - picks.length
  if (missing <= 0) return picks
  const jobs = await findBiggestOpenJobs(now, missing, picks.map(linkedSlug))
  return [...picks, ...jobs.map(jobToFeatured)]
}

export function findLiveFeaturedItems(now: Date): Promise<FeaturedItem[]> {
  return prisma.featuredItem.findMany({
    where: {
      AND: [
        { isActive: true },
        { OR: [{ startDate: null }, { startDate: { lte: now } }] },
        { OR: [{ endDate: null }, { endDate: { gte: now } }] },
      ],
    },
    orderBy: [{ isPinned: "desc" }, { sortOrder: "asc" }],
  })
}

function findBiggestOpenJobs(now: Date, count: number, excludedSlugs: string[]): Promise<JobCard[]> {
  return prisma.job.findMany({
    where: {
      status: "ACTIVE",
      moderation: "APPROVED",
      lastDate: { gt: new Date(now.getTime() - DAY_MS) },
      slug: { notIn: excludedSlugs },
    },
    select: JOB_CARD_SELECT,
    orderBy: [{ totalVacancies: { sort: "desc", nulls: "last" } }, { lastDate: "asc" }],
    take: count,
  })
}

function linkedSlug({ linkUrl }: FeaturedItem): string {
  const path = linkUrl.split(/[?#]/)[0]
  return path.split("/").filter(Boolean).at(-1) ?? ""
}

function jobToFeatured(job: JobCard): FeaturedSlideItem {
  return {
    id: job.id,
    title: cleanTitle(job.title),
    type: "JOB",
    badge: "Government Job",
    organization: getOrgAlias(job.department.name),
    info: null,
    dateText: null,
    image: null,
    ctaLabel: "View Details",
    ctaUrl: null,
    linkUrl: `/apply/${job.slug}`,
    isPinned: false,
  }
}
