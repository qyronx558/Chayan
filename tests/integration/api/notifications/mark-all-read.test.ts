import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, updateMany } = vi.hoisted(() => ({ auth: vi.fn(), updateMany: vi.fn() }))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: { userNotification: { updateMany } } }))

import { PUT } from "@/app/api/user/notifications/route"

const put = (body: unknown) => PUT(new NextRequest("http://localhost/api/user/notifications", { method: "PUT", body: JSON.stringify(body) }))

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue({ user: { id: "u1" } })
})

describe("PUT /api/user/notifications", () => {
  it("marks only the signed-in user's unread notifications", async () => {
    expect((await put({ read: true })).status).toBe(200)
    expect(updateMany).toHaveBeenCalledWith({ where: { userId: "u1", read: false }, data: { read: true } })
  })

  it("refuses visitors without an account", async () => {
    auth.mockResolvedValue(null)
    expect((await put({ read: true })).status).toBe(401)
    expect(updateMany).not.toHaveBeenCalled()
  })

  it("refuses anything but mark-as-read", async () => {
    expect((await put({ read: false })).status).toBe(400)
    expect(updateMany).not.toHaveBeenCalled()
  })
})
