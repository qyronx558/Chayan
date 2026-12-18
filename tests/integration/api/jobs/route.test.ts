import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, prismaMock, applyContentScope, rankCandidateList, staffAudit, notifyUsers, sendNotificationSMS, validateJobLocation, findMissingRelation } = vi.hoisted(() => ({
  auth: vi.fn(),
  prismaMock: { job: { findMany: vi.fn(), count: vi.fn(), create: vi.fn() } },
  applyContentScope: vi.fn(),
  rankCandidateList: vi.fn(),
  staffAudit: vi.fn(),
  notifyUsers: vi.fn(),
  sendNotificationSMS: vi.fn(),
  validateJobLocation: vi.fn(),
  findMissingRelation: vi.fn(),
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/lib/admin-content", () => ({ applyContentScope, CREATED_BY_SELECT: { createdBy: { select: { id: true } } }, scopeErrorStatus: () => 403 }))
vi.mock("@/lib/cache", () => ({ publicApiResponse: (body: unknown) => Response.json(body, { headers: { "x-public": "1" } }) }))
vi.mock("@/lib/trending/rank", () => ({ rankCandidateList }))
vi.mock("@/lib/moderation", () => ({ staffAudit, defaultModerationForRole: (role: string) => (role === "SUPER_ADMIN" ? "APPROVED" : "PENDING") }))
vi.mock("@/lib/notifications", () => ({ notifyUsers }))
vi.mock("@/lib/sms", () => ({ sendNotificationSMS }))
vi.mock("@/lib/revalidate-content", () => ({ revalidateJobById: vi.fn() }))
vi.mock("@/lib/locations-server", () => ({ buildJobLocationWhere: () => [], findDistrictIdByName: vi.fn(), validateJobLocation }))
vi.mock("@/lib/relations", async (orig) => ({ ...(await orig<typeof import("@/lib/relations")>()), findMissingRelation }))

import { GET, POST } from "@/app/api/jobs/route"
import { encodeCursor } from "@/lib/keyset"

const get = (query: string) => GET(new NextRequest(`https://chayanjobs.test/api/jobs?${query}`))
const post = (body: unknown) =>
  POST(new NextRequest("https://chayanjobs.test/api/jobs", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }))

const findManyArgs = () => prismaMock.job.findMany.mock.calls[0][0]

beforeEach(() => {
  vi.resetAllMocks()
  applyContentScope.mockResolvedValue({ isAdminScope: false })
  prismaMock.job.findMany.mockResolvedValue([])
  prismaMock.job.count.mockResolvedValue(0)
  sendNotificationSMS.mockResolvedValue(undefined)
})

describe("GET /api/jobs (public)", () => {
  it("pages the latest jobs by keyset with a total on the first page", async () => {
    prismaMock.job.findMany.mockResolvedValue([{ id: "a", createdAt: new Date("2026-12-01") }, { id: "b", createdAt: new Date("2026-11-30") }, { id: "c", createdAt: new Date("2026-11-29") }])
    prismaMock.job.count.mockResolvedValue(30)

    const res = await get("limit=2&search=ssc&status=ACTIVE&minVacancies=10&hasApplyLink=1&categoryId=cat")
    const body = await res.json()

    expect(res.headers.get("x-public")).toBe("1")
    expect(findManyArgs().take).toBe(3)
    expect(findManyArgs().where).toMatchObject({ status: "ACTIVE", categoryId: "cat", totalVacancies: { gte: 10 }, applyLink: { not: null } })
    expect(findManyArgs().where.OR).toHaveLength(7)
    expect(body.data.map((j: { id: string }) => j.id)).toEqual(["a", "b"])
    expect(body.pagination).toMatchObject({ page: 1, limit: 2, total: 30, totalPages: 15 })
    expect(body.pagination.nextCursor).toEqual(expect.any(String))
  })

  it("skips the count when a cursor is given", async () => {
    const cursor = encodeCursor({ createdAt: new Date("2026-12-01T00:00:00Z"), id: "a" })

    const body = await (await get(`limit=1&cursor=${cursor}`)).json()

    expect(prismaMock.job.count).not.toHaveBeenCalled()
    expect(findManyArgs().where.AND).toHaveLength(2)
    expect(body.pagination.total).toBeUndefined()
  })

  it("ranks a candidate pool for the trending sort", async () => {
    prismaMock.job.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }])
    prismaMock.job.count.mockResolvedValue(2)
    rankCandidateList.mockResolvedValue({ ranked: [{ item: { id: "b" } }, { item: { id: "a" } }], fallback: false, windowDays: 7 })

    const body = await (await get("sort=trending&limit=1&page=2")).json()

    expect(rankCandidateList).toHaveBeenCalledWith("jobs", [{ id: "a" }, { id: "b" }])
    expect(body.data).toEqual([{ id: "a" }])
    expect(body.trending).toEqual({ fallback: false, windowDays: 7 })
    expect(body.pagination).toMatchObject({ page: 2, limit: 1, total: 2, totalPages: 2 })
  })

  it("uses offset pages for other sorts", async () => {
    await get("sort=last_date_asc&page=3&limit=5")
    expect(findManyArgs()).toMatchObject({ orderBy: { lastDate: "asc" }, skip: 10, take: 5 })
  })

  it("narrows closing-soon jobs to the next week", async () => {
    await get("closingSoon=1&sort=name_asc")
    const lastDate = findManyArgs().where.lastDate
    expect(lastDate.gte).toBeInstanceOf(Date)
    expect(lastDate.lte.getTime() - lastDate.gte.getTime()).toBeGreaterThan(6 * 86_400_000)
    expect(findManyArgs().orderBy).toEqual({ title: "asc" })
  })
})

describe("GET /api/jobs (admin)", () => {
  beforeEach(() => {
    applyContentScope.mockResolvedValue({ isAdminScope: true })
    auth.mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } })
  })

  it("refuses an unknown tab", async () => {
    expect((await get("tab=bogus")).status).toBe(400)
  })

  it("reports a scope failure with its status", async () => {
    applyContentScope.mockRejectedValue(new Error("nope"))
    expect((await get("")).status).toBe(403)
  })

  it("shows the signed-in admin's own pending jobs on the draft tab, with tab counts", async () => {
    prismaMock.job.count.mockResolvedValue(4)

    const res = await get("tab=draft&includeCounts=1")
    const body = await res.json()

    expect(res.headers.get("x-public")).toBeNull()
    expect(findManyArgs().where).toMatchObject({ moderation: "PENDING", createdById: "admin-1" })
    expect(findManyArgs().include.createdBy).toBeDefined()
    const countWheres = prismaMock.job.count.mock.calls.slice(1).map((call) => call[0].where)
    expect(countWheres).toEqual([{}, { moderation: "APPROVED" }, { moderation: "PENDING" }, { moderation: "PENDING", createdById: "admin-1" }, { moderation: "REJECTED" }])
    expect(body.counts).toEqual({ all: 4, published: 4, needsReview: 4, draft: 4, rejected: 4 })
  })

  it("needs a session for the draft tab", async () => {
    auth.mockResolvedValue(null)
    expect((await get("tab=draft")).status).toBe(401)
  })

  it("filters the review tabs by moderation state", async () => {
    await get("tab=needs")
    expect(findManyArgs().where).toEqual({ moderation: "PENDING" })
  })
})

describe("POST /api/jobs", () => {
  const valid = { title: "SSC CGL 2026", slug: "ssc-cgl-2026", departmentId: "dep", categoryId: "cat", jobLevel: "CENTRAL", salary: "₹50,000", summary: null }

  beforeEach(() => {
    auth.mockResolvedValue({ user: { id: "sa", role: "SUPER_ADMIN" } })
    findMissingRelation.mockResolvedValue(null)
    validateJobLocation.mockResolvedValue({ ok: true, value: { jobLevel: "CENTRAL", stateId: null, districtId: null } })
    prismaMock.job.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "j1", ...data }))
  })

  it("rejects visitors and non-admins", async () => {
    auth.mockResolvedValue(null)
    expect((await post(valid)).status).toBe(401)
    auth.mockResolvedValue({ user: { id: "u", role: "USER" } })
    expect((await post(valid)).status).toBe(403)
  })

  it("requires a department", async () => {
    const res = await post({ ...valid, departmentId: "none" })
    expect(res.status).toBe(400)
  })

  it("creates an approved job, drops empty optional fields and notifies subscribers", async () => {
    const res = await post({ ...valid, districtName: "Pune" })

    expect(res.status).toBe(201)
    const data = prismaMock.job.create.mock.calls[0][0].data
    expect(data).toMatchObject({
      title: "SSC CGL 2026",
      department: { connect: { id: "dep" } },
      category: { connect: { id: "cat" } },
      salary: "₹50,000",
      status: "ACTIVE",
      moderation: "APPROVED",
      reviewedById: "sa",
      createdBy: { connect: { id: "sa" } },
    })
    expect(data).not.toHaveProperty("summary")
    expect(data).not.toHaveProperty("districtName")
    expect(data).not.toHaveProperty("state")
    expect(notifyUsers).toHaveBeenCalledWith("JOB", "SSC CGL 2026", "ssc-cgl-2026")
    expect(staffAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "CREATE", entity: "Job", entityId: "j1" }))
  })

  it("keeps an admin's job pending and silent", async () => {
    auth.mockResolvedValue({ user: { id: "ad", role: "ADMIN" } })
    await post(valid)
    const data = prismaMock.job.create.mock.calls[0][0].data
    expect(data.moderation).toBe("PENDING")
    expect(data).not.toHaveProperty("reviewedById")
    expect(notifyUsers).not.toHaveBeenCalled()
  })

  it("returns the location validation message", async () => {
    validateJobLocation.mockResolvedValue({ ok: false, error: "State is required for state jobs" })
    const res = await post(valid)
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe("State is required for state jobs")
  })
})
