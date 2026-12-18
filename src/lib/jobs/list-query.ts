import type { Prisma } from "@prisma/client"
import type { ListTab } from "@/lib/admin/access"
import { buildJobLocationWhere } from "@/lib/locations-server"
import { buildDateRange, dateInDays, parseNumber, parsePostedWithin, postedSince } from "@/lib/listing-filters"

const DEFAULT_LIMIT = 10
const MAX_LIMIT = 100
const CLOSING_SOON_DAYS = 7

export interface JobListQuery {
  page: number
  limit: number
  sort: string
  tab: string
  includeCounts: boolean
}

export function parseJobListQuery(params: URLSearchParams): JobListQuery {
  return {
    page: Math.max(1, parseInt(params.get("page") || "1")),
    limit: Math.min(MAX_LIMIT, Math.max(1, parseInt(params.get("limit") || String(DEFAULT_LIMIT)))),
    sort: params.get("sort") || "latest",
    tab: params.get("tab") || "",
    includeCounts: params.get("includeCounts") === "1",
  }
}

const SEARCHABLE_FIELDS = (search: string): Prisma.JobWhereInput[] => {
  const contains = { contains: search, mode: "insensitive" as const }
  return [
    { title: contains },
    { advertisementNo: contains },
    { education: contains },
    { department: { name: contains } },
    { category: { name: contains } },
    { state: { name: contains } },
    { district: { name: contains } },
  ]
}

export function jobFilterWhere(params: URLSearchParams): Prisma.JobWhereInput {
  const where: Prisma.JobWhereInput = {}
  const search = params.get("search")
  if (search) where.OR = SEARCHABLE_FIELDS(search)
  const location = buildJobLocationWhere(params)
  if (location.length) where.AND = location
  Object.assign(where, exactFilters(params), dateFilters(params))
  return where
}

function exactFilters(params: URLSearchParams): Prisma.JobWhereInput {
  const where: Prisma.JobWhereInput = {}
  const minVacancies = parseNumber(params.get("minVacancies"), 0)
  const qualification = params.get("qualification")
  for (const key of ["categoryId", "departmentId", "stateId"] as const) {
    const value = params.get(key)
    if (value) where[key] = value
  }
  const status = params.get("status")
  if (status) where.status = status as "ACTIVE" | "EXPIRED" | "UPCOMING"
  if (qualification) where.education = { contains: qualification, mode: "insensitive" }
  if (minVacancies > 0) where.totalVacancies = { gte: minVacancies }
  if (params.get("hasApplyLink") === "1") where.applyLink = { not: null }
  return where
}

function dateFilters(params: URLSearchParams): Prisma.JobWhereInput {
  const where: Prisma.JobWhereInput = {}
  const lastDateRange = buildDateRange(params.get("fromDate"), params.get("toDate"))
  const closingRange = params.get("closingSoon") === "1" ? { gte: new Date(), lte: dateInDays(CLOSING_SOON_DAYS) } : undefined
  if (lastDateRange || closingRange) where.lastDate = { ...lastDateRange, ...closingRange }
  const postedWithin = parsePostedWithin(params.get("postedWithin"))
  if (postedWithin > 0) where.createdAt = { gte: postedSince(postedWithin) }
  return where
}

const TAB_MODERATION: Record<Exclude<ListTab, "all" | "draft">, "APPROVED" | "PENDING" | "REJECTED"> = {
  published: "APPROVED",
  needs: "PENDING",
  rejected: "REJECTED",
}

export function tabWhere(tab: ListTab, userId: string): Prisma.JobWhereInput {
  if (tab === "all") return {}
  if (tab === "draft") return { moderation: "PENDING", createdById: userId }
  return { moderation: TAB_MODERATION[tab] }
}

const SORT_ORDER: Record<string, Prisma.JobOrderByWithRelationInput> = {
  oldest: { createdAt: "asc" },
  last_date_asc: { lastDate: "asc" },
  last_date_desc: { lastDate: "desc" },
  name_asc: { title: "asc" },
  name_desc: { title: "desc" },
}

export function jobOrderBy(sort: string): Prisma.JobOrderByWithRelationInput {
  return SORT_ORDER[sort] ?? { createdAt: "desc" }
}
