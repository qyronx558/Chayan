import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"

const { auth, prismaMock } = vi.hoisted(() => ({
  auth: vi.fn(),
  prismaMock: { newsSettings: { findUnique: vi.fn(), upsert: vi.fn() }, newsStory: { findMany: vi.fn() }, agentAction: { count: vi.fn() }, log: { create: vi.fn() }, auditLog: { create: vi.fn() } },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import { GET, PUT } from "@/app/api/admin/news/route"

const save = (body: unknown) => PUT(new NextRequest("http://localhost/api/admin/news", { method: "PUT", body: JSON.stringify(body) }))

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { id: "u1", role: "SUPER_ADMIN" } })
  prismaMock.newsStory.findMany.mockResolvedValue([])
  prismaMock.agentAction.count.mockResolvedValue(0)
})

it.each([[null, 401], ["USER", 403], ["ADMIN", 403]])("refuses %s", async (role, status) => {
  auth.mockResolvedValue(role && { user: { id: "u1", role } })
  expect([(await GET()).status, (await save({ enabled: true, maxPerDay: 6 })).status]).toEqual([status, status])
  expect(prismaMock.newsSettings.upsert).not.toHaveBeenCalled()
})

it("says that news is off until somebody starts it", async () => {
  prismaMock.newsSettings.findUnique.mockResolvedValue(null)
  expect((await (await GET()).json()).settings).toEqual({ enabled: false, maxPerDay: 6 })
})

it.each([0, 21, 2.5])("refuses a limit of %s stories", async (maxPerDay) => {
  expect((await save({ enabled: true, maxPerDay })).status).toBe(400)
  expect(prismaMock.newsSettings.upsert).not.toHaveBeenCalled()
})

it("starts and stops news", async () => {
  expect((await save({ enabled: false, maxPerDay: 3 })).status).toBe(200)
  expect(prismaMock.newsSettings.upsert.mock.calls[0][0].update).toMatchObject({ enabled: false, maxPerDay: 3, updatedById: "u1" })
})
