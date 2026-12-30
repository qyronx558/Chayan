import { beforeEach, expect, it, vi } from "vitest"

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { job: { findMany } } }))

import { GET } from "@/app/api/tools/open-jobs/route"

const row = {
  slug: "clerk-2027", title: "Clerk", summary: null, jobLevel: "STATE", ageLimit: "<p>18 to 35 years as on 01 January 2027</p>", education: "Graduate", experience: null,
  lastDate: new Date("2027-01-10T00:00:00Z"), department: { name: "Revenue" }, state: { name: "Bihar", slug: "bihar" },
}

beforeEach(() => {
  findMany.mockReset()
  vi.useFakeTimers({ now: new Date("2026-12-30T20:00:00Z"), toFake: ["Date"] })
})

it("asks only for approved jobs that are open today in India", async () => {
  findMany.mockResolvedValue([row])
  const response = await GET()
  expect(findMany.mock.calls[0][0].where).toEqual({ moderation: "APPROVED", status: "ACTIVE", OR: [{ lastDate: null }, { lastDate: { gte: new Date("2026-12-31T00:00:00Z") } }] })
  expect(response.headers.get("cache-control")).toContain("public")
  expect((await response.json()).data).toEqual([
    {
      slug: "clerk-2027", title: "Clerk", department: "Revenue", level: "STATE", state: { name: "Bihar", slug: "bihar" }, lastDate: "2027-01-10",
      ageText: "18 to 35 years as on 01 January 2027", studyText: "Graduate",
      criteria: { age: { kind: "limits", min: 18, max: 35, on: "2027-01-01", strict: false }, study: { kind: "level", level: "graduate" }, conditions: [] },
    },
  ])
})

it("answers in plain words when the database fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  findMany.mockRejectedValue(new Error("secret host"))
  const response = await GET()
  expect(response.status).toBe(500)
  expect(JSON.stringify(await response.json())).not.toContain("secret")
})
