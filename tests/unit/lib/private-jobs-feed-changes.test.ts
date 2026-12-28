import { beforeEach, expect, it, vi } from "vitest"

const { privateJob, privateJobFeed } = vi.hoisted(() => ({
  privateJob: { findMany: vi.fn(), updateMany: vi.fn() },
  privateJobFeed: { findUnique: vi.fn(), update: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: { privateJob, privateJobFeed } }))
vi.mock("@/lib/cache", () => ({ revalidatePublicContent: vi.fn() }))

import { syncFeed } from "@/lib/private-jobs/feed-sync"
import type { FeedSettings } from "@/lib/private-jobs/settings"

const activeJobs = ["1", "2", "3", "4", "5"].map((id) => ({ id: `job${id}`, externalId: id, contentHash: "old", status: "ACTIVE", closedAt: null }))
const updateManyCloses = (count: number) =>
  privateJob.updateMany.mockImplementation(async ({ data }) => ({ count: data.status === "EXPIRED" ? count : 1 }))
/** Jobs 1 to 4 are still on the board; job 5 is gone. */
const board = vi.fn(async () =>
  Response.json(["1", "2", "3", "4"].map((id) => ({ id, text: `Engineer ${id}`, hostedUrl: `https://jobs.lever.co/acme/${id}`, categories: { location: "Bengaluru" } })))
) as unknown as typeof fetch
const sync = () => syncFeed("feed1", { fetchImpl: board, settings: {} as FeedSettings, revalidate: false })

beforeEach(() => {
  vi.clearAllMocks()
  privateJobFeed.findUnique.mockResolvedValue({
    id: "feed1", provider: "LEVER", boardToken: "acme", indiaOnly: true, createdById: "admin1",
    company: { id: "c1", name: "Acme", website: null, verifiedStatus: "VERIFIED" },
  })
  Object.assign(privateJob, { update: vi.fn() })
})

it("does not refresh the page of a job that is missing from its source for the first time", async () => {
  privateJob.findMany.mockResolvedValueOnce(activeJobs)
  updateManyCloses(0)
  const { changedIds, stats } = await sync()
  expect(stats.closed).toBe(0)
  expect(changedIds).toEqual(["job1", "job2", "job3", "job4"])
})

it("refreshes the page of a job that was closed", async () => {
  privateJob.findMany.mockResolvedValueOnce(activeJobs).mockResolvedValueOnce([{ id: "job5" }])
  updateManyCloses(1)
  const { changedIds } = await sync()
  expect(changedIds).toContain("job5")
})
