import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, prismaMock, writeAuditLog, revalidatePublicContent } = vi.hoisted(() => ({
  auth: vi.fn(),
  prismaMock: {
    contentRetentionSettings: { findUnique: vi.fn(), upsert: vi.fn() },
    featuredItem: { findMany: vi.fn() },
    job: { findMany: vi.fn(), deleteMany: vi.fn(), count: vi.fn() },
    privateJob: { findMany: vi.fn(), deleteMany: vi.fn(), count: vi.fn() },
    bookmark: { deleteMany: vi.fn() },
    jobView: { deleteMany: vi.fn() },
    application: { findMany: vi.fn() },
    pushFollow: { findMany: vi.fn() },
    discussionThread: { findMany: vi.fn() },
    coinLedger: { findMany: vi.fn() },
    rewardEnrollment: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
  writeAuditLog: vi.fn(),
  revalidatePublicContent: vi.fn(),
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/lib/moderation", () => ({ writeAuditLog }))
vi.mock("@/lib/cache", () => ({ revalidatePublicContent }))

import { GET, PATCH, POST } from "@/app/api/admin/retention/route"
import { jobPurgeWhere, privateJobPurgeWhere, purgeExpiredContent } from "@/lib/retention"
import { NextRequest } from "next/server"

const superAdmin = { user: { id: "u1", role: "SUPER_ADMIN" } }
const jobs = [
  { id: "j1", slug: "old-job", title: "Old job" },
  { id: "j2", slug: "tracked-job", title: "Tracked job" },
  { id: "j3", slug: "featured-job", title: "Featured job" },
  { id: "j4", slug: "discussed-job", title: "Discussed job" },
]
const privateJobs = [
  { id: "p1", slug: "old-private", title: "Old private" },
  { id: "p2", slug: "coin-private", title: "Coin private" },
]

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue(superAdmin)
  prismaMock.contentRetentionSettings.findUnique.mockResolvedValue(null)
  prismaMock.contentRetentionSettings.upsert.mockImplementation(async ({ create }) => ({ ...create, updatedAt: new Date() }))
  prismaMock.featuredItem.findMany.mockResolvedValue([{ linkUrl: "https://x.test/apply/featured-job", ctaUrl: null }])
  prismaMock.job.findMany.mockImplementation(async ({ where }) => (where.id ? [] : jobs))
  prismaMock.privateJob.findMany.mockImplementation(async ({ where }) => (where.id ? [] : privateJobs))
  prismaMock.application.findMany.mockResolvedValue([{ jobId: "j2" }])
  prismaMock.pushFollow.findMany.mockResolvedValue([])
  prismaMock.discussionThread.findMany.mockImplementation(async ({ where }) => (where.postType === "JOB" ? [{ postId: "j4" }] : []))
  prismaMock.coinLedger.findMany.mockResolvedValue([{ jobId: "p2" }])
  prismaMock.rewardEnrollment.findMany.mockResolvedValue([])
  prismaMock.job.count.mockResolvedValue(3)
  prismaMock.privateJob.count.mockResolvedValue(2)
  prismaMock.bookmark.deleteMany.mockReturnValue("bookmarks")
  prismaMock.jobView.deleteMany.mockReturnValue("views")
  prismaMock.job.deleteMany.mockImplementation(({ where }) => ({ count: where.id.in.length }))
  prismaMock.privateJob.deleteMany.mockImplementation(({ where }) => ({ count: where.id.in.length }))
  prismaMock.$transaction.mockImplementation(async (ops: unknown[]) => ops)
})

describe("purge rules", () => {
  it("only targets expired postings past the grace period with no linked content", () => {
    const cutoff = new Date("2026-11-01T00:00:00Z")
    expect(jobPurgeWhere(cutoff)).toMatchObject({
      status: "EXPIRED",
      result: { none: {} },
      admitCard: { none: {} },
      answerKey: { none: {} },
      syllabus: { none: {} },
    })
    expect(privateJobPurgeWhere(cutoff)).toMatchObject({ status: "EXPIRED", applications: { none: {} } })
  })

  it("dry run deletes nothing and keeps protected postings", async () => {
    const r = await purgeExpiredContent({ jobGraceDays: 30, privateJobGraceDays: 30, dryRun: true })
    expect(r.jobs).toEqual({ deleted: 1, kept: 3 })
    expect(r.privateJobs).toEqual({ deleted: 1, kept: 1 })
    expect(r.slugs).toEqual({ job: ["old-job"], privateJob: ["old-private"] })
    expect(prismaMock.$transaction).not.toHaveBeenCalled()
    expect(prismaMock.contentRetentionSettings.upsert).not.toHaveBeenCalled()
  })

  it("keeps a job somebody follows, so its result can still be announced", async () => {
    prismaMock.pushFollow.findMany.mockResolvedValue([{ jobId: "j1" }])
    const r = await purgeExpiredContent({ jobGraceDays: 30, privateJobGraceDays: 30, dryRun: true })
    expect(r.jobs).toEqual({ deleted: 0, kept: 4 })
  })

  it("deletes only unprotected ids, with their bookmarks and views", async () => {
    const r = await purgeExpiredContent({ jobGraceDays: 30, privateJobGraceDays: 30 })
    expect(r.jobs.deleted).toBe(1)
    expect(prismaMock.bookmark.deleteMany).toHaveBeenCalledWith({ where: { jobId: { in: ["j1"] } } })
    expect(prismaMock.jobView.deleteMany).toHaveBeenCalledWith({ where: { jobId: { in: ["j1"] } } })
    expect(prismaMock.job.deleteMany.mock.calls[0][0].where).toMatchObject({ id: { in: ["j1"] }, status: "EXPIRED" })
    expect(prismaMock.privateJob.deleteMany.mock.calls[0][0].where).toMatchObject({ id: { in: ["p1"] }, status: "EXPIRED" })
    expect(prismaMock.contentRetentionSettings.upsert).toHaveBeenCalled()
  })

  it("respects the per-run cap", async () => {
    prismaMock.application.findMany.mockResolvedValue([])
    prismaMock.discussionThread.findMany.mockResolvedValue([])
    prismaMock.featuredItem.findMany.mockResolvedValue([])
    const r = await purgeExpiredContent({ jobGraceDays: 30, privateJobGraceDays: 30, dryRun: true, maxPerKind: 2 })
    expect(r.jobs.deleted).toBe(2)
    expect(r.capped).toBe(true)
  })
})

describe("admin API", () => {
  it("is super admin only", async () => {
    auth.mockResolvedValue({ user: { id: "a", role: "ADMIN" } })
    expect((await GET()).status).toBe(403)
    expect((await POST()).status).toBe(403)
  })

  it("GET returns settings, totals and a preview without slugs", async () => {
    const body = await (await GET()).json()
    expect(body.settings).toMatchObject({ enabled: true, jobGraceDays: 30, privateJobGraceDays: 30 })
    expect(body.preview.jobs.deleted).toBe(1)
    expect(body.preview.slugs).toBeUndefined()
    expect(prismaMock.$transaction).not.toHaveBeenCalled()
  })

  it("PATCH validates grace days", async () => {
    const bad = new NextRequest("https://x.test/api", { method: "PATCH", body: JSON.stringify({ jobGraceDays: 1 }) })
    expect((await PATCH(bad)).status).toBe(400)
    const ok = new NextRequest("https://x.test/api", { method: "PATCH", body: JSON.stringify({ enabled: false }) })
    expect((await PATCH(ok)).status).toBe(200)
    expect(writeAuditLog).toHaveBeenCalled()
  })

  it("POST deletes and refreshes the deleted pages", async () => {
    const body = await (await POST()).json()
    expect(body.result.jobs.deleted).toBe(1)
    expect(revalidatePublicContent).toHaveBeenCalledWith("job", "old-job")
    expect(revalidatePublicContent).toHaveBeenCalledWith("private-job", "old-private")
  })
})
