import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const MODELS = ["job", "result", "admitCard", "answerKey", "privateJob", "blogPost"] as const
const { prismaMock } = vi.hoisted(() => ({ prismaMock: {} as Record<string, { findMany: ReturnType<typeof vi.fn> }> }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/components/home/landing/shared", () => ({ SectionHeader: () => null }))

import { GET } from "@/app/api/search/route"
import { RelatedJobs } from "@/components/blog/RelatedJobs"

beforeEach(() => {
  for (const model of MODELS) prismaMock[model] = { findMany: vi.fn().mockResolvedValue([]) }
})

describe("content waiting for review", () => {
  it.each(MODELS)("is left out of the filtered search (%s)", async (model) => {
    await GET(new NextRequest("https://example.com/api/search?category=c1"))
    expect(prismaMock[model].findMany.mock.calls[0][0].where).toMatchObject({ moderation: "APPROVED" })
  })

  it("is left out of the jobs under an article", async () => {
    await RelatedJobs({ tags: ["railway"] })
    expect(prismaMock.job.findMany.mock.calls[0][0].where).toMatchObject({ status: "ACTIVE", moderation: "APPROVED" })
  })
})

describe("jobs under an article", () => {
  it("are not replaced by unrelated new jobs when none match", async () => {
    expect(await RelatedJobs({ tags: ["zzz"] })).toBeNull()
    expect(prismaMock.job.findMany).toHaveBeenCalledTimes(1)
  })
})
