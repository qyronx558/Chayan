import { beforeEach, describe, expect, it, vi } from "vitest"

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { featuredItem: { findMany: vi.fn() }, job: { findMany: vi.fn() } },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import { findHomeFeatured, MIN_HOME_FEATURED } from "@/lib/featured-home"

const now = new Date("2026-12-29T10:00:00Z")
const picks = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `f${i}`, linkUrl: `/apply/pick-${i}?ref=home` }))

beforeEach(() => {
  prismaMock.job.findMany.mockResolvedValue([
    { id: "j1", title: "BPSC AEDO | Chayanjobs", slug: "bpsc-aedo", department: { name: "Bihar Public Service Commission" } },
  ])
})

describe("findHomeFeatured", () => {
  it("fills the free places after the editors' picks", async () => {
    prismaMock.featuredItem.findMany.mockResolvedValue(picks(5))

    const items = await findHomeFeatured(now)

    expect(prismaMock.job.findMany.mock.calls[0][0].take).toBe(MIN_HOME_FEATURED - 5)
    expect(items.map((item) => item.id)).toEqual(["f0", "f1", "f2", "f3", "f4", "j1"])
    expect(items[5]).toMatchObject({ title: "BPSC AEDO", linkUrl: "/apply/bpsc-aedo", organization: "BPSC" })
  })

  it("asks only for approved open jobs that are not already picked", async () => {
    prismaMock.featuredItem.findMany.mockResolvedValue(picks(1))

    await findHomeFeatured(now)

    expect(prismaMock.job.findMany.mock.calls[0][0].where).toEqual({
      status: "ACTIVE",
      moderation: "APPROVED",
      lastDate: { gt: new Date("2026-12-28T10:00:00Z") },
      slug: { notIn: ["pick-0"] },
    })
  })

  it.each([MIN_HOME_FEATURED, MIN_HOME_FEATURED + 1])("shows all %i picks without adding jobs", async (count) => {
    prismaMock.featuredItem.findMany.mockResolvedValue(picks(count))

    expect(await findHomeFeatured(now)).toHaveLength(count)
    expect(prismaMock.job.findMany).not.toHaveBeenCalled()
  })
})
