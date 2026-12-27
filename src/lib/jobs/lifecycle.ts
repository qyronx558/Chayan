import { prisma } from "@/lib/prisma"

const DAY_MS = 86_400_000

/** Closes jobs whose last date is before `today` and returns their slugs. */
export async function expireJobs(today: Date): Promise<string[]> {
  const closing = await prisma.job.findMany({ where: { status: { not: "EXPIRED" }, lastDate: { lt: today } }, select: { id: true, slug: true } })
  if (closing.length) await prisma.job.updateMany({ where: { id: { in: closing.map((job) => job.id) } }, data: { status: "EXPIRED" } })
  return closing.map((job) => job.slug)
}

/** Marks jobs whose form opens by `today` as active and returns their slugs. */
export async function openJobs(today: Date): Promise<string[]> {
  const opening = await prisma.job.findMany({ where: { status: "UPCOMING", startDate: { lte: today } }, select: { id: true, slug: true } })
  if (opening.length) await prisma.job.updateMany({ where: { id: { in: opening.map((job) => job.id) } }, data: { status: "ACTIVE" } })
  return opening.map((job) => job.slug)
}

/** Live jobs closing today or tomorrow: their stored pages are rebuilt so search engines read the right countdown. */
export async function closingSoonSlugs(today: Date): Promise<string[]> {
  const jobs = await prisma.job.findMany({
    where: { status: "ACTIVE", moderation: "APPROVED", lastDate: { gte: today, lte: new Date(today.getTime() + DAY_MS) } },
    select: { slug: true },
  })
  return jobs.map((job) => job.slug)
}
