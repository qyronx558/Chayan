import { beforeEach, describe, expect, it, vi } from "vitest"

const { prismaMock, cacheOptions } = vi.hoisted(() => ({
  cacheOptions: [] as unknown[],
  prismaMock: {
    privateJob: { groupBy: vi.fn() },
    job: { groupBy: vi.fn() },
    state: { findMany: vi.fn() },
    district: { findMany: vi.fn() },
  },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (load: unknown, _key: string[], options: unknown) => (cacheOptions.push(options), load),
}))

import { GET } from "@/app/api/jobs/map/route"

const count = (n: number) => ({ _count: { _all: n } })

beforeEach(() => {
  vi.clearAllMocks()
  prismaMock.privateJob.groupBy.mockResolvedValue([])
  prismaMock.job.groupBy.mockResolvedValue([])
  prismaMock.state.findMany.mockResolvedValue([{ id: "s1", name: "Bihar", slug: "bihar" }])
  prismaMock.district.findMany.mockResolvedValue([
    { id: "d1", name: "Gaya", slug: "gaya" },
    { id: "d2", name: "New district", slug: "not-on-the-map-yet" },
  ])
})

describe("GET /api/jobs/map", () => {
  it("places cities it knows and leaves the rest out", async () => {
    prismaMock.privateJob.groupBy.mockResolvedValue([
      { country: "IN", city: "Pune", ...count(3) },
      { country: "IN", city: "Nowhereville", ...count(8) },
      { country: "Atlantis", city: "Pune", ...count(1) },
    ])
    const { data } = await (await GET()).json()
    expect(data.cities).toEqual([["IN", "Pune", expect.closeTo(18.5, 0), expect.closeTo(73.9, 0), 3]])
  })

  it("counts state-wide and district jobs apart", async () => {
    prismaMock.job.groupBy.mockResolvedValue([
      { jobLevel: "STATE", stateId: "s1", districtId: null, ...count(4) },
      { jobLevel: "DISTRICT", stateId: "s1", districtId: "d1", ...count(2) },
      { jobLevel: "DISTRICT", stateId: "s1", districtId: "d2", ...count(1) },
      { jobLevel: "STATE", stateId: null, districtId: null, ...count(9) },
    ])
    const { data } = await (await GET()).json()
    expect(data.states).toEqual([["Bihar", "bihar", expect.any(Number), expect.any(Number), 4]])
    expect(data.districts.map((d: unknown[]) => [d[0], d[6]])).toEqual([["Gaya", 2], ["New district", 1]])
    expect(data.districts[1].slice(4, 6)).toEqual(data.states[0].slice(2, 4))
  })

  it("counts only open, approved jobs", async () => {
    await GET()
    const live = { status: "ACTIVE", moderation: "APPROVED" }
    expect(prismaMock.privateJob.groupBy.mock.calls[0][0].where).toMatchObject(live)
    expect(prismaMock.job.groupBy.mock.calls[0][0].where).toMatchObject({ ...live, jobLevel: { in: ["STATE", "DISTRICT"] } })
  })

  it("reads the database once a day, untouched by content updates", async () => {
    expect(cacheOptions).toContainEqual({ revalidate: 86400 })
    expect((await GET()).headers.get("cache-control")).toContain("s-maxage=21600")
  })

  it("does not cache a failure", async () => {
    prismaMock.job.groupBy.mockRejectedValue(new Error("offline"))
    const res = await GET()
    expect(res.status).toBe(500)
    expect(res.headers.get("cache-control") ?? "").not.toContain("s-maxage")
  })
})
