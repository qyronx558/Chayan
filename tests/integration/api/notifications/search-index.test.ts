import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const { auth, notification, scheduleSearchIndexRefresh } = vi.hoisted(() => ({
  auth: vi.fn(),
  notification: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
  scheduleSearchIndexRefresh: vi.fn(),
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: { notification } }))
vi.mock("@/lib/notifications", () => ({ notifyUsers: vi.fn(), existingNotificationHrefs: vi.fn() }))
vi.mock("@/lib/sms", () => ({ sendNotificationSMS: vi.fn(async () => undefined) }))
vi.mock("@/lib/search-index-refresh", () => ({ scheduleSearchIndexRefresh }))

import { POST } from "@/app/api/notifications/route"
import { DELETE, PUT } from "@/app/api/notifications/[id]/route"

const saved = { id: "n1", title: "RRB NTPC open", slug: "rrb-ntpc-open", content: null }
const context = { params: Promise.resolve({ id: "n1" }) }
const request = (method: string) =>
  new NextRequest("https://example.com/api/notifications", {
    method,
    body: method === "DELETE" ? undefined : JSON.stringify({ title: saved.title, slug: saved.slug, categoryId: "c1" }),
  })

beforeEach(() => {
  scheduleSearchIndexRefresh.mockReset()
  auth.mockReset().mockResolvedValue({ user: { id: "u1", role: "ADMIN" } })
  notification.findUnique.mockReset().mockImplementation(async ({ where }) => (where.id ? saved : null))
  notification.findFirst.mockReset().mockResolvedValue(null)
  for (const write of [notification.create, notification.update, notification.delete]) write.mockReset().mockResolvedValue(saved)
})

const writes = [
  { name: "creating", send: () => POST(request("POST")), query: notification.create },
  { name: "editing", send: () => PUT(request("PUT"), context), query: notification.update },
  { name: "deleting", send: () => DELETE(request("DELETE"), context), query: notification.delete },
]

describe.each(writes)("$name a notification", ({ send, query }) => {
  it("updates the search index", async () => {
    expect((await send()).ok).toBe(true)
    expect(scheduleSearchIndexRefresh).toHaveBeenCalledTimes(1)
  })

  it("leaves the index alone when the database refuses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    query.mockRejectedValue(new Error("database is down"))
    expect((await send()).ok).toBe(false)
    expect(scheduleSearchIndexRefresh).not.toHaveBeenCalled()
  })
})
