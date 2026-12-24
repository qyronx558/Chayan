import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { jobFilterWhere } from "@/lib/jobs/list-query"
import { publicJobPage } from "@/lib/jobs/public-page"
import { KEYSET_ORDER, pageWithCursor } from "@/lib/keyset"
import { filterKey, type InitialListing, type ListingKind } from "./initial"

/** Same size as PUBLIC_INFINITE_LIMIT, so page 2 of the API continues where these rows end. */
export const FIRST_PAGE_SIZE = 12

const APPROVED = { moderation: "APPROVED" } as const
const NEWEST = { createdAt: "desc" } as const
const WITH_JOB = { department: true, category: true, job: true } as const
const NEWEST_12 = { where: APPROVED, orderBy: NEWEST, take: FIRST_PAGE_SIZE } as const

export type FirstPageFilters = Record<string, string>
type FirstRows = Pick<InitialListing, "items" | "total" | "nextCursor">

const LOADERS: Record<ListingKind, (filters: FirstPageFilters) => Promise<FirstRows>> = {
  jobs: firstJobs,
  "private-jobs": firstPrivateJobs,
  results: () =>
    rowsAndTotal(
      prisma.result.findMany({ where: APPROVED, include: WITH_JOB, orderBy: [{ resultDate: "desc" }, NEWEST], take: FIRST_PAGE_SIZE }),
      prisma.result.count({ where: APPROVED })
    ),
  "admit-cards": () => rowsAndTotal(prisma.admitCard.findMany({ ...NEWEST_12, include: WITH_JOB }), prisma.admitCard.count({ where: APPROVED })),
  "answer-keys": () => rowsAndTotal(prisma.answerKey.findMany({ ...NEWEST_12, include: WITH_JOB }), prisma.answerKey.count({ where: APPROVED })),
  admissions: () =>
    rowsAndTotal(prisma.admission.findMany({ ...NEWEST_12, include: { department: true, category: true } }), prisma.admission.count({ where: APPROVED })),
  syllabus: () => rowsAndTotal(prisma.syllabus.findMany({ ...NEWEST_12, include: WITH_JOB }), prisma.syllabus.count({ where: APPROVED })),
}

/**
 * The newest rows of a public list. `filters` are the ones the list starts with, such as its state.
 * Null only while building without a database: the browser then loads the list itself.
 */
export async function loadFirstPage(kind: ListingKind, filters: FirstPageFilters): Promise<InitialListing | null> {
  try {
    const { items, total, nextCursor } = await LOADERS[kind](filters)
    return {
      endpoint: `/api/${kind}`,
      filterKey: filterKey(filters),
      items: JSON.parse(JSON.stringify(items)),
      total,
      totalPages: Math.ceil(total / FIRST_PAGE_SIZE),
      nextCursor,
    }
  } catch (error) {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw error
    console.error(`[listing] Could not load the first ${kind} while building:`, error)
    return null
  }
}

async function rowsAndTotal(rows: Promise<{ id: string }[]>, count: Promise<number>): Promise<FirstRows> {
  const [items, total] = await Promise.all([rows, count])
  return { items, total }
}

async function firstJobs(filters: FirstPageFilters): Promise<FirstRows> {
  const where: Prisma.JobWhereInput = { ...jobFilterWhere(new URLSearchParams(filters)), ...APPROVED }
  const page = await publicJobPage(where, { page: 1, limit: FIRST_PAGE_SIZE, sort: "latest", tab: "", includeCounts: false }, null)
  return { items: page.data as { id: string }[], total: page.pagination.total ?? 0, nextCursor: "nextCursor" in page.pagination ? page.pagination.nextCursor : undefined }
}

async function firstPrivateJobs(filters: FirstPageFilters): Promise<FirstRows> {
  const where: Prisma.PrivateJobWhereInput = {
    ...APPROVED,
    status: "ACTIVE",
    ...(filters.remote === "REMOTE" ? { remotePolicy: "REMOTE" } : {}),
    ...(filters.fresher === "1" ? { isFresherFriendly: true } : {}),
    ...(filters.walkin === "1" ? { isWalkIn: true } : {}),
  }
  const [rows, total] = await Promise.all([
    prisma.privateJob.findMany({ where, include: { company: true }, orderBy: KEYSET_ORDER, take: FIRST_PAGE_SIZE + 1 }),
    prisma.privateJob.count({ where }),
  ])
  return { ...pageWithCursor(rows, FIRST_PAGE_SIZE), total }
}
