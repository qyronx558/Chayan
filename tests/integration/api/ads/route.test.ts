import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, adsSettings, writeAuditLog, revalidateTag } = vi.hoisted(() => ({
  auth: vi.fn(),
  adsSettings: { findUnique: vi.fn(), upsert: vi.fn() },
  writeAuditLog: vi.fn(),
  revalidateTag: vi.fn(),
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: { adsSettings } }))
vi.mock("@/lib/moderation", () => ({ writeAuditLog }))
vi.mock("next/cache", () => ({ revalidateTag, revalidatePath: vi.fn(), unstable_cache: (fn: unknown) => fn }))

import { GET, PUT } from "@/app/api/admin/ads/route"
import { GET as publicGET } from "@/app/api/ads/settings/route"
import { DEFAULT_ADS_SETTINGS } from "@/lib/ads/settings"

const put = (body: unknown) => PUT(new NextRequest("https://x.test/api/admin/ads", { method: "PUT", body: JSON.stringify(body) }))

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue({ user: { id: "u1", role: "SUPER_ADMIN" } })
  adsSettings.findUnique.mockResolvedValue(null)
  adsSettings.upsert.mockResolvedValue({ updatedAt: new Date("2026-12-19T00:00:00Z") })
})

describe("admin ads API", () => {
  it.each([
    [null, 401],
    [{ user: { id: "u2", role: "ADMIN" } }, 403],
  ])("refuses anyone but a super admin (%o)", async (session, status) => {
    auth.mockResolvedValue(session)
    expect((await GET()).status).toBe(status)
    expect((await put(DEFAULT_ADS_SETTINGS)).status).toBe(status)
    expect(adsSettings.upsert).not.toHaveBeenCalled()
  })

  it("returns the defaults before the first save", async () => {
    expect(await (await GET()).json()).toEqual({ success: true, settings: DEFAULT_ADS_SETTINGS, updatedAt: null })
  })

  it("saves, refreshes the public copy and writes the audit log", async () => {
    const response = await put({ ...DEFAULT_ADS_SETTINGS, socialBar: true })
    expect(response.status).toBe(200)
    expect(adsSettings.upsert.mock.calls[0][0].update).toMatchObject({ config: { socialBar: true }, updatedById: "u1" })
    expect(revalidateTag).toHaveBeenCalledWith("ads", { expire: 0 })
    expect(writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ entity: "AdsSettings", userId: "u1" }))
  })

  it.each([null, {}, { ...DEFAULT_ADS_SETTINGS, units: [{ id: "x", name: "x", type: "banner", key: "<script>", src: "x" }] }])("rejects invalid settings", async (body) => {
    expect((await put(body)).status).toBe(400)
    expect(adsSettings.upsert).not.toHaveBeenCalled()
  })
})

describe("public ads settings", () => {
  it("serves the defaults while the table does not exist yet", async () => {
    adsSettings.findUnique.mockRejectedValue(Object.assign(new Error("no table"), { code: "P2021" }))
    expect(await (await publicGET()).json()).toEqual(DEFAULT_ADS_SETTINGS)
  })

  it("answers 503 without caching when the database is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    adsSettings.findUnique.mockRejectedValue(new Error("down"))
    const response = await publicGET()
    expect(response.status).toBe(503)
    expect(response.headers.get("cache-control")).toBe("no-store")
  })
})
