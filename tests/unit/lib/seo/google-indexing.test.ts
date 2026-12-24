import { beforeEach, describe, expect, it, vi } from "vitest"

const db = vi.hoisted(() => ({
  job: { findMany: vi.fn() },
  privateJob: { findMany: vi.fn() },
  seoPage: { findMany: vi.fn() },
  googleIndexNotice: { findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
}))
const gsc = vi.hoisted(() => ({ gscConfigured: vi.fn(), accessToken: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))
vi.mock("@/lib/seo/gsc", () => gsc)
vi.mock("@/lib/seo/credentials", () => ({ loadSeoCredentials: vi.fn() }))

import { notifyGoogleOfJobs, planNotices } from "@/lib/seo/google-indexing"

const openJob = (slug: string) => ({ slug, status: "ACTIVE", lastDate: null, updatedAt: new Date("2026-12-01") })
const sentUrls = (fetchFn: ReturnType<typeof vi.fn>) => fetchFn.mock.calls.map(([, init]) => new URL(JSON.parse(init.body).url).pathname)

beforeEach(() => {
  vi.clearAllMocks()
  gsc.gscConfigured.mockReturnValue(true)
  gsc.accessToken.mockResolvedValue("token")
  db.job.findMany.mockResolvedValue([])
  db.privateJob.findMany.mockResolvedValue([])
  db.seoPage.findMany.mockResolvedValue([])
  db.googleIndexNotice.findMany.mockResolvedValue([])
})

describe("planNotices", () => {
  const sentAt = new Date("2026-12-20")

  it("sends removals, then edits, then new pages", () => {
    const pages = [
      { path: "/apply/new", isOpen: true, editedAt: sentAt },
      { path: "/apply/edited", isOpen: true, editedAt: new Date("2026-12-21") },
      { path: "/apply/same", isOpen: true, editedAt: new Date("2026-12-19") },
    ]
    const sent = new Map(["/apply/gone", "/apply/edited", "/apply/same"].map((path) => [path, sentAt]))
    expect(planNotices(pages, sent)).toEqual([
      { path: "/apply/gone", type: "URL_DELETED" },
      { path: "/apply/edited", type: "URL_UPDATED" },
      { path: "/apply/new", type: "URL_UPDATED" },
    ])
  })

  it("leaves out closed jobs Google was never told about", () => {
    expect(planNotices([{ path: "/apply/old", isOpen: false, editedAt: sentAt }], new Map())).toEqual([])
  })
})

describe("notifyGoogleOfJobs", () => {
  it("does nothing until Search Console is connected", async () => {
    gsc.gscConfigured.mockReturnValue(false)
    const fetchFn = vi.fn()
    expect(await notifyGoogleOfJobs(fetchFn)).toMatchObject({ sent: 0, skipped: expect.any(String) })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it("sends government jobs before private jobs and skips hidden pages", async () => {
    db.job.findMany.mockResolvedValue([openJob("gov"), openJob("hidden")])
    db.privateJob.findMany.mockResolvedValue([{ slug: "dev" }])
    db.seoPage.findMany.mockResolvedValue([{ path: "/apply/hidden" }])
    const fetchFn = vi.fn().mockResolvedValue(new Response("{}"))
    expect(await notifyGoogleOfJobs(fetchFn)).toEqual({ sent: 2, waiting: 0 })
    expect(sentUrls(fetchFn)).toEqual(["/apply/gov", "/private-jobs/dev"])
  })

  it("stays inside the daily quota", async () => {
    db.job.findMany.mockResolvedValue(Array.from({ length: 220 }, (_, i) => openJob(`j${i}`)))
    db.googleIndexNotice.findMany.mockResolvedValue(Array.from({ length: 195 }, (_, i) => ({ path: `/apply/j${i}`, sentAt: new Date() })))
    const fetchFn = vi.fn().mockImplementation(async () => new Response("{}"))
    expect(await notifyGoogleOfJobs(fetchFn)).toEqual({ sent: 5, waiting: 20 })
  })

  it("reports a refusal and does not record the page as sent", async () => {
    db.job.findMany.mockResolvedValue([openJob("gov")])
    const fetchFn = vi.fn().mockResolvedValue(new Response("not an owner", { status: 403 }))
    await expect(notifyGoogleOfJobs(fetchFn)).rejects.toThrow("HTTP 403")
    expect(db.googleIndexNotice.upsert).not.toHaveBeenCalled()
  })
})
