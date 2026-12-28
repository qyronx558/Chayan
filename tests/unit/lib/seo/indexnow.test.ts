import { expect, it, vi } from "vitest"

const { findPrivateJobs, prisma } = vi.hoisted(() => {
  const empty = { findMany: vi.fn(async () => []) }
  const findPrivateJobs = vi.fn(async () => [{ slug: "newest-job" }])
  return {
    findPrivateJobs,
    prisma: { job: empty, privateJob: { findMany: findPrivateJobs }, result: empty, admitCard: empty, answerKey: empty, admission: empty, syllabus: empty, blogPost: empty },
  }
})
vi.mock("@/lib/prisma", () => ({ prisma }))
vi.mock("@/lib/seo/settings", () => ({ getSeoSettings: vi.fn(), recordSeoState: vi.fn() }))

import { changedPathsSince } from "@/lib/seo/indexnow"

it("announces only the newest private jobs, because feeds add thousands", async () => {
  expect(await changedPathsSince(new Date())).toEqual(["/private-jobs/newest-job"])
  expect(findPrivateJobs).toHaveBeenCalledWith(expect.objectContaining({ orderBy: { createdAt: "desc" }, take: 200 }))
})
