import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))

import { GET as overview } from "@/app/api/admin/seo/overview/route"
import { GET as settings, PATCH as patchSettings } from "@/app/api/admin/seo/settings/route"
import { POST as run } from "@/app/api/admin/seo/run/route"

beforeEach(() => auth.mockReset())

describe("SEO APIs are super-admin only", () => {
  it("401 without a session", async () => {
    auth.mockResolvedValue(null)
    expect((await overview()).status).toBe(401)
  })

  it.each(["USER", "ADMIN"])("403 for %s", async (role) => {
    auth.mockResolvedValue({ user: { id: "u1", role } })
    expect((await overview()).status).toBe(403)
    expect((await settings()).status).toBe(403)
    expect((await patchSettings(new Request("http://x", { method: "PATCH", body: "{}" }) as never)).status).toBe(403)
    expect((await run(new Request("http://x", { method: "POST", body: "{}" }) as never)).status).toBe(403)
  })
})
