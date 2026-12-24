import { cleanJobDescription } from "@/lib/private-jobs/description"
import { normalizeJobSalary } from "@/lib/private-jobs/salary"
import { normalizeJobGeo } from "@/lib/private-jobs/geo"
import { NextRequest, NextResponse } from "next/server"
import { scheduleLogoLookup } from "@/lib/private-jobs/logo"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import { privateJobSchema } from "@/lib/validations"
import { isAdmin } from "@/lib/roles"
import { applyContentScope, CREATED_BY_SELECT, scopeErrorStatus } from "@/lib/admin-content"
import { defaultModerationForRole, writeAuditLog } from "@/lib/moderation"
import { isListTab } from "@/lib/admin/access"
import { findOrCreateCompany } from "@/lib/companies"
import { notifyUsers } from "@/lib/notifications"
import { sendNotificationSMS } from "@/lib/sms"
import { publicApiResponse } from "@/lib/cache"
import { revalidatePrivateJobById } from "@/lib/revalidate-content"
import { CANDIDATE_POOL_SIZE } from "@/lib/trending/config"
import { rankCandidateList, type AnyItem } from "@/lib/trending/rank"
import { computeTrustScore } from "@/lib/private-jobs-trust"
import { dedupeHash } from "@/lib/private-jobs/normalize"
import { normalizeOptionalId, findMissingRelation, missingRelationResponse, prismaRelationErrorResponse } from "@/lib/relations"
import { parseNumber, parsePostedWithin, postedSince } from "@/lib/listing-filters"
import { decodeCursor, keysetAfter, KEYSET_ORDER, pageWithCursor } from "@/lib/keyset"
import { toErrorResponse, publicErrorMessage } from "@/lib/errors"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"))
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "12")))
    const search = searchParams.get("search") || ""
    const type = searchParams.get("type") || ""
    const status = searchParams.get("status") || ""
    const companyId = searchParams.get("companyId") || ""
    const location = searchParams.get("location") || ""
    const country = (searchParams.get("country") || "").trim().slice(0, 60)
    const city = (searchParams.get("city") || "").trim().slice(0, 80)
    const remote = searchParams.get("remote") || ""
    const minSalary = parseInt(searchParams.get("minSalary") || "0") || 0
    const exp = searchParams.get("exp") || ""
    const fresher = searchParams.get("fresher") || ""
    const walkin = searchParams.get("walkin") || ""
    const skill = searchParams.get("skill") || ""
    const category = searchParams.get("category") || ""
    const qualification = searchParams.get("qualification") || ""
    const minVacancies = parseNumber(searchParams.get("minVacancies"), 0)
    const minTrust = parseNumber(searchParams.get("minTrust"), 0)
    const postedWithin = parsePostedWithin(searchParams.get("postedWithin"))
    const sort = searchParams.get("sort") || "new"
    const tab = searchParams.get("tab") || ""
    const includeCounts = searchParams.get("includeCounts") === "1"
    const skip = (page - 1) * limit

    const where: Prisma.PrivateJobWhereInput = {}

    let isAdminScope = false
    try {
      ;({ isAdminScope } = await applyContentScope(where, searchParams))
    } catch (e) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(e, "Forbidden") },
        { status: scopeErrorStatus(e) }
      )
    }

    if (tab && !isListTab(tab)) {
      return NextResponse.json({ success: false, error: "Invalid tab" }, { status: 400 })
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" as const } },
        { company: { name: { contains: search, mode: "insensitive" as const } } },
        { skills: { has: search } },
        { location: { contains: search, mode: "insensitive" as const } },
        { category: { contains: search, mode: "insensitive" as const } },
        { qualification: { contains: search, mode: "insensitive" as const } },
      ]
    }
    if (type && type !== "all") where.type = type as Prisma.PrivateJobWhereInput["type"]
    // Public lists show live openings unless a status is asked for ("all" = every status);
    // closed postings pile up quickly once feeds run, so they never flood the default view.
    if (status && status !== "all") where.status = status
    else if (!status && !isAdminScope) where.status = "ACTIVE"
    if (companyId && companyId !== "all") where.companyId = companyId
    if (location && location !== "all") where.location = { contains: location, mode: "insensitive" }
    if (country && country !== "all") where.country = country
    if (city && city !== "all") where.city = city
    if (remote && remote !== "all") where.remotePolicy = remote as Prisma.PrivateJobWhereInput["remotePolicy"]
    if (minSalary > 0) where.salaryMax = { gte: minSalary }
    if (exp) {
      const yrs = parseInt(exp)
      // Pushed onto AND (not assigned) so it can never drop another AND condition.
      if (!isNaN(yrs)) where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), { OR: [{ expMax: null }, { expMax: { gte: yrs } }] }]
    }
    if (fresher === "1") where.isFresherFriendly = true
    if (walkin === "1") where.isWalkIn = true
    if (skill && skill !== "all") where.skills = { has: skill }
    if (category && category !== "all") where.category = category
    if (qualification) where.qualification = { contains: qualification, mode: "insensitive" }
    if (minVacancies > 0) where.vacancies = { gte: minVacancies }
    if (minTrust > 0) where.trustScore = { gte: minTrust }
    if (postedWithin > 0) where.createdAt = { gte: postedSince(postedWithin) }

    const baseWhere: Prisma.PrivateJobWhereInput = { ...where }

    const session = isAdminScope && (includeCounts || tab === "draft") ? await auth() : null

    if (isAdminScope && tab && tab !== "all") {
      if (tab === "published") where.moderation = "APPROVED"
      else if (tab === "needs") where.moderation = "PENDING"
      else if (tab === "rejected") where.moderation = "REJECTED"
      else if (tab === "draft") {
        if (!session?.user) {
          return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
        }
        where.moderation = "PENDING"
        where.createdById = session.user.id
      }
    }

    const orderBy =
      sort === "salary" ? [{ salaryMax: "desc" as const }, { createdAt: "desc" as const }] :
      sort === "trust" ? [{ trustScore: "desc" as const }, { createdAt: "desc" as const }] :
      [{ createdAt: "desc" as const }]

    if (sort === "trending" && !isAdminScope) {
      const [pool, total] = await Promise.all([
        prisma.privateJob.findMany({
          where,
          include: { company: true },
          orderBy,
          take: CANDIDATE_POOL_SIZE,
        }),
        prisma.privateJob.count({ where }),
      ])
      const { ranked, fallback, windowDays } = await rankCandidateList("private-jobs", pool as unknown as AnyItem[])
      const payload = {
        success: true,
        data: ranked.slice(skip, skip + limit).map((r) => r.item),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        trending: { fallback, windowDays },
      }
      return publicApiResponse(payload, "private")
    }

    const cursor = decodeCursor(searchParams.get("cursor"))
    if (!isAdminScope && sort !== "salary" && sort !== "trust") {
      const keysetWhere = cursor ? { AND: [where, keysetAfter(cursor)] } : where
      const [rows, total] = await Promise.all([
        prisma.privateJob.findMany({
          where: keysetWhere,
          include: { company: true },
          orderBy: KEYSET_ORDER,
          take: limit + 1,
        }),
        cursor ? Promise.resolve(undefined) : prisma.privateJob.count({ where }),
      ])
      const { items, nextCursor } = pageWithCursor(rows, limit)
      return publicApiResponse(
        {
          success: true,
          data: items,
          pagination: {
            page,
            limit,
            ...(total !== undefined ? { total, totalPages: Math.ceil(total / limit) } : {}),
            nextCursor,
          },
        },
        "private"
      )
    }

    const [items, total] = await Promise.all([
      prisma.privateJob.findMany({
        where,
        include: { company: true, ...(isAdminScope ? CREATED_BY_SELECT : {}) },
        orderBy,
        skip,
        take: limit,
      }),
      prisma.privateJob.count({ where }),
    ])

    let counts: { all: number; published: number; needsReview: number; draft: number; rejected: number } | undefined
    if (isAdminScope && includeCounts) {
      const mine = session?.user ? { createdById: session.user.id } : {}
      const [all, published, needsReview, draft, rejected] = await Promise.all([
        prisma.privateJob.count({ where: baseWhere }),
        prisma.privateJob.count({ where: { ...baseWhere, moderation: "APPROVED" } }),
        prisma.privateJob.count({ where: { ...baseWhere, moderation: "PENDING" } }),
        prisma.privateJob.count({ where: { ...baseWhere, moderation: "PENDING", ...mine } }),
        prisma.privateJob.count({ where: { ...baseWhere, moderation: "REJECTED" } }),
      ])
      counts = { all, published, needsReview, draft, rejected }
    }

    const payload = {
      success: true,
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      ...(counts ? { counts } : {}),
    }
    return isAdminScope ? NextResponse.json(payload) : publicApiResponse(payload, "private")
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch private jobs")
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session || !isAdmin(session.user.role)) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const validation = privateJobSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json({ success: false, error: validation.error.issues[0].message }, { status: 400 })
    }

    const { companyId: rawCompanyId, companyName: rawCompanyName, skills, isFresherFriendly, isWalkIn, ...rest } = validation.data
    const companyId = normalizeOptionalId(rawCompanyId)
    const companyName = typeof rawCompanyName === "string" ? rawCompanyName.trim() || undefined : undefined
    if (!companyId && !companyName) {
      return NextResponse.json({ success: false, error: "Select an existing company or enter a new company name" }, { status: 400 })
    }
    const company = companyName ? await findOrCreateCompany(companyName) : await prisma.company.findUnique({ where: { id: companyId! } })
    if (!company) {
      const missing = await findMissingRelation({ companyId })
      if (missing) return missingRelationResponse(missing)
      return NextResponse.json({ success: false, error: "Selected Company no longer exists. Please refresh and select again." }, { status: 400 })
    }
    // Pasted HTML source / <style> designs are stored as clean markup.
    rest.description = cleanJobDescription(rest.description) ?? rest.description
    // Country (ISO) + canonical city, derived from the location text when not picked.
    normalizeJobGeo(rest)
    // Amounts typed in a foreign currency: keep them, store the INR equivalent for filters.
    normalizeJobSalary(rest)
    const trust = computeTrustScore({
      applicationUrl: rest.applicationUrl,
      applicationEmail: rest.applicationEmail,
      proofUrl: rest.proofUrl,
      companyWebsite: company?.website,
      companyVerified: company?.verifiedStatus === "VERIFIED",
      description: rest.description,
    })
    const job = await prisma.privateJob.create({
      data: {
        ...rest,
        ...(isFresherFriendly != null ? { isFresherFriendly } : {}),
        ...(isWalkIn != null ? { isWalkIn } : {}),
        skills: skills ?? [],
        trustScore: trust.score,
        dedupeHash: dedupeHash(company.name, rest.title, rest.location),
        moderation: defaultModerationForRole(session.user.role),
        ...(session.user.role === "SUPER_ADMIN"
          ? { reviewedById: session.user.id, reviewedAt: new Date() }
          : {}),
        company: { connect: { id: company.id } },
        createdBy: { connect: { id: session.user.id } },
      },
    })
    await writeAuditLog({
      action: "CREATE",
      entity: "PrivateJob",
      entityId: job.id,
      userId: session.user.id,
      details: `Created by ${session.user.email} (${session.user.id}) moderation=${job.moderation}`,
    })
    await revalidatePrivateJobById(job.id)

    // Notify subscribers only for approved (live) content; pending items notify on approval.
    if (job.moderation === "APPROVED") {
      await notifyUsers("PRIVATE_JOB", job.title, job.slug, `New private job posted: ${job.title}`)
      sendNotificationSMS("PRIVATE_JOB", job.title, job.slug, `New private job posted: ${job.title}`).catch(console.error)
    }

    // Look up the company's real logo once the response is sent (no-op when it already has one).
    scheduleLogoLookup([job.companyId])
    return NextResponse.json({ success: true, data: job }, { status: 201 })
  } catch (error) {
    const friendly = prismaRelationErrorResponse(error)
    if (friendly) return friendly
    return toErrorResponse(error, "Failed to create private job")
  }
}
