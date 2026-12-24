import { prisma } from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import { jobOrderBy, type JobListQuery } from "@/lib/jobs/list-query"
import { keysetAfter, KEYSET_ORDER, pageWithCursor, type KeysetCursor } from "@/lib/keyset"
import { CANDIDATE_POOL_SIZE } from "@/lib/trending/config"
import { rankCandidateList, type AnyItem } from "@/lib/trending/rank"

export const PUBLIC_INCLUDE = {
  department: true,
  category: true,
  state: true,
  district: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.JobInclude

export function pagination({ page, limit }: JobListQuery, total: number) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) }
}

export async function publicJobPage(where: Prisma.JobWhereInput, query: JobListQuery, cursor: KeysetCursor | null) {
  if (query.sort === "trending") return trendingJobPage(where, query)
  if (query.sort === "latest" || query.sort === "newest") return keysetJobPage(where, query, cursor)
  const [jobs, total] = await offsetJobPage(where, query, PUBLIC_INCLUDE)
  return { success: true, data: jobs, pagination: pagination(query, total) }
}

async function trendingJobPage(where: Prisma.JobWhereInput, query: JobListQuery) {
  const [pool, total] = await Promise.all([
    prisma.job.findMany({ where, include: PUBLIC_INCLUDE, orderBy: jobOrderBy(query.sort), take: CANDIDATE_POOL_SIZE }),
    prisma.job.count({ where }),
  ])
  const { ranked, fallback, windowDays } = await rankCandidateList("jobs", pool as unknown as AnyItem[])
  const skip = (query.page - 1) * query.limit
  return {
    success: true,
    data: ranked.slice(skip, skip + query.limit).map((entry) => entry.item),
    pagination: pagination(query, total),
    trending: { fallback, windowDays },
  }
}

async function keysetJobPage(where: Prisma.JobWhereInput, query: JobListQuery, cursor: KeysetCursor | null) {
  const [rows, total] = await Promise.all([
    prisma.job.findMany({ where: cursor ? { AND: [where, keysetAfter(cursor)] } : where, include: PUBLIC_INCLUDE, orderBy: KEYSET_ORDER, take: query.limit + 1 }),
    cursor ? undefined : prisma.job.count({ where }),
  ])
  const { items, nextCursor } = pageWithCursor(rows, query.limit)
  const totals = total === undefined ? {} : { total, totalPages: Math.ceil(total / query.limit) }
  return { success: true, data: items, pagination: { page: query.page, limit: query.limit, ...totals, nextCursor } }
}

export function offsetJobPage(where: Prisma.JobWhereInput, query: JobListQuery, include: Prisma.JobInclude) {
  return Promise.all([
    prisma.job.findMany({ where, include, orderBy: jobOrderBy(query.sort), skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.job.count({ where }),
  ])
}
