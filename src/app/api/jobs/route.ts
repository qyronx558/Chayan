import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { jobSchema } from "@/lib/validations"
import { Prisma } from "@prisma/client"
import type { z } from "zod"
import { notifyUsers } from "@/lib/notifications"
import { sendNotificationSMS } from "@/lib/sms"
import { isAdmin } from "@/lib/roles"
import { applyContentScope, CREATED_BY_SELECT, scopeErrorStatus } from "@/lib/admin-content"
import { defaultModerationForRole, staffAudit } from "@/lib/moderation"
import { isListTab } from "@/lib/admin/access"
import { publicApiResponse } from "@/lib/cache"
import { revalidateJobById } from "@/lib/revalidate-content"
import { normalizeOptionalId, normalizeRequiredId, findMissingRelation, missingRelationResponse, prismaRelationErrorResponse } from "@/lib/relations"
import { CANDIDATE_POOL_SIZE } from "@/lib/trending/config"
import { rankCandidateList, type AnyItem } from "@/lib/trending/rank"
import { findDistrictIdByName, validateJobLocation } from "@/lib/locations-server"
import { jobFilterWhere, jobOrderBy, parseJobListQuery, tabWhere, type JobListQuery } from "@/lib/jobs/list-query"
import { decodeCursor, keysetAfter, KEYSET_ORDER, pageWithCursor, type KeysetCursor } from "@/lib/keyset"
import { toErrorResponse, publicErrorMessage } from "@/lib/errors"

const PUBLIC_INCLUDE = {
  department: true,
  category: true,
  state: true,
  district: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.JobInclude

const MODERATION_COUNTS = { published: "APPROVED", needsReview: "PENDING", rejected: "REJECTED" } as const

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams
    const query = parseJobListQuery(params)
    const where: Prisma.JobWhereInput = {}
    let isAdminScope = false
    try {
      ;({ isAdminScope } = await applyContentScope(where, params))
    } catch (e) {
      return NextResponse.json({ success: false, error: publicErrorMessage(e, "Forbidden") }, { status: scopeErrorStatus(e) })
    }
    if (query.tab && !isListTab(query.tab)) return NextResponse.json({ success: false, error: "Invalid tab" }, { status: 400 })
    Object.assign(where, jobFilterWhere(params))
    if (!isAdminScope) return publicApiResponse(await publicJobPage(where, query, decodeCursor(params.get("cursor"))), "gov")
    return adminJobPage(where, query)
  } catch (error) {
    console.error("[jobs] Failed to fetch jobs:", error)
    return NextResponse.json({ success: false, error: "Unable to load jobs. Please try again shortly." }, { status: 500 })
  }
}

function pagination({ page, limit }: JobListQuery, total: number) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) }
}

async function publicJobPage(where: Prisma.JobWhereInput, query: JobListQuery, cursor: KeysetCursor | null) {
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

function offsetJobPage(where: Prisma.JobWhereInput, query: JobListQuery, include: Prisma.JobInclude) {
  return Promise.all([
    prisma.job.findMany({ where, include, orderBy: jobOrderBy(query.sort), skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.job.count({ where }),
  ])
}

async function adminJobPage(baseWhere: Prisma.JobWhereInput, query: JobListQuery) {
  const tab = isListTab(query.tab) ? query.tab : "all"
  const session = query.includeCounts || tab === "draft" ? await auth() : null
  if (tab === "draft" && !session?.user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
  const userId = session?.user?.id ?? ""
  const where = { ...baseWhere, ...tabWhere(tab, userId) }
  const [jobs, total] = await offsetJobPage(where, query, { ...PUBLIC_INCLUDE, ...CREATED_BY_SELECT })
  const counts = query.includeCounts ? await moderationCounts(baseWhere, session?.user?.id) : undefined
  return NextResponse.json({ success: true, data: jobs, pagination: pagination(query, total), ...(counts ? { counts } : {}) })
}

async function moderationCounts(baseWhere: Prisma.JobWhereInput, userId: string | undefined) {
  const count = (extra: Prisma.JobWhereInput) => prisma.job.count({ where: { ...baseWhere, ...extra } })
  const [all, published, needsReview, draft, rejected] = await Promise.all([
    count({}),
    count({ moderation: MODERATION_COUNTS.published }),
    count({ moderation: MODERATION_COUNTS.needsReview }),
    count({ moderation: "PENDING", ...(userId ? { createdById: userId } : {}) }),
    count({ moderation: MODERATION_COUNTS.rejected }),
  ])
  return { all, published, needsReview, draft, rejected }
}

type JobInput = z.infer<typeof jobSchema>
type Staff = { id: string; role: string }

const badRequest = (error: string) => NextResponse.json({ success: false, error }, { status: 400 })

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    if (!isAdmin(session.user.role)) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 })
    const body = await request.json()
    const validation = jobSchema.safeParse(body)
    if (!validation.success) return badRequest(validation.error.issues[0].message)
    const relations = await resolveRelations(validation.data, body.districtName)
    if (relations instanceof NextResponse) return relations
    const job = await prisma.job.create({ data: jobCreateInput(validation.data, relations, session.user) })
    await announceJob(job, session.user)
    return NextResponse.json({ success: true, data: job }, { status: 201 })
  } catch (error) {
    const friendly = prismaRelationErrorResponse(error)
    if (friendly) return friendly
    return toErrorResponse(error, "Failed to create job")
  }
}

interface JobRelations {
  departmentId: string
  categoryId: string
  jobLevel: Prisma.JobCreateInput["jobLevel"]
  stateId: string | null
  districtId: string | null
}

async function resolveRelations(input: JobInput, districtName: unknown): Promise<JobRelations | NextResponse> {
  const departmentId = normalizeRequiredId(input.departmentId)
  const categoryId = normalizeRequiredId(input.categoryId)
  const stateId = normalizeOptionalId(input.stateId)
  const districtId = await districtFromInput(stateId, normalizeOptionalId(input.districtId), districtName)
  if (districtId instanceof NextResponse) return districtId
  if (!departmentId) return badRequest("Department is required")
  if (!categoryId) return badRequest("Category is required")
  const missing = await findMissingRelation({ departmentId, categoryId })
  if (missing) return missingRelationResponse(missing)
  const location = await validateJobLocation({ jobLevel: input.jobLevel, stateId, districtId })
  if (!location.ok) return badRequest(location.error)
  return { departmentId, categoryId, ...location.value }
}

async function districtFromInput(stateId: string | null, districtId: string | null, districtName: unknown): Promise<string | null | NextResponse> {
  const name = typeof districtName === "string" ? districtName.trim() : ""
  if (districtId || !stateId || !name) return districtId
  const found = await findDistrictIdByName(stateId, name)
  return found ?? badRequest(`District "${name}" not found in the selected state`)
}

function jobCreateInput(input: JobInput, relations: JobRelations, staff: Staff): Prisma.JobCreateInput {
  return {
    ...presentFields(input, OPTIONAL_JOB_FIELDS),
    title: input.title,
    slug: input.slug,
    department: { connect: { id: relations.departmentId } },
    category: { connect: { id: relations.categoryId } },
    jobLevel: relations.jobLevel,
    ...(relations.stateId ? { state: { connect: { id: relations.stateId } } } : {}),
    ...(relations.districtId ? { district: { connect: { id: relations.districtId } } } : {}),
    status: input.status || "ACTIVE",
    moderation: defaultModerationForRole(staff.role),
    ...(staff.role === "SUPER_ADMIN" ? { reviewedById: staff.id, reviewedAt: new Date() } : {}),
    createdBy: { connect: { id: staff.id } },
  }
}

const OPTIONAL_JOB_FIELDS = [
  "advertisementNo", "totalVacancies", "salary", "location", "ageLimit", "ageRelaxation", "education",
  "selectionProcess", "applicationFee", "importantDates", "documentsRequired", "howToApply",
  "officialNotification", "officialWebsite", "applyLink", "experience", "summary", "startDate", "lastDate",
] as const satisfies readonly (keyof JobInput & keyof Prisma.JobCreateInput)[]

type OptionalJobField = (typeof OPTIONAL_JOB_FIELDS)[number]

function presentFields(input: JobInput, keys: readonly OptionalJobField[]): Partial<Record<OptionalJobField, NonNullable<JobInput[OptionalJobField]>>> {
  return Object.fromEntries(keys.flatMap((key) => (input[key] === undefined || input[key] === null ? [] : [[key, input[key]]])))
}

async function announceJob(job: { id: string; title: string; slug: string; moderation: string }, staff: Staff & { name?: string | null; email?: string | null }) {
  await staffAudit({ action: "CREATE", entity: "Job", entityId: job.id, user: staff, note: `Created "${job.title}" moderation=${job.moderation}` })
  await revalidateJobById(job.id)
  if (job.moderation !== "APPROVED") return
  await notifyUsers("JOB", job.title, job.slug)
  sendNotificationSMS("JOB", job.title, job.slug).catch(console.error)
}
