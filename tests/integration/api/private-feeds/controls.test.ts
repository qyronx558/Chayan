import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, prismaMock, writeAuditLog } = vi.hoisted(() => ({
  auth: vi.fn(),
  prismaMock: { privateJobFeed: { updateMany: vi.fn() } },
  writeAuditLog: vi.fn(),
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/lib/moderation", () => ({ writeAuditLog }))

import { GET as RUNS_GET, POST as RUNS_POST } from "@/app/api/admin/private-feeds/runs/route"
import { POST as CANCEL } from "@/app/api/admin/private-feeds/runs/cancel/route"
import { POST as BULK } from "@/app/api/admin/private-feeds/bulk/route"

const req = (body: unknown) => new NextRequest("https://x.test/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
const fetchMock = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  vi.stubGlobal("fetch", fetchMock)
  auth.mockResolvedValue({ user: { id: "u1", role: "SUPER_ADMIN" } })
  vi.stubEnv("INGEST_GITHUB_TOKEN", "tok")
  vi.stubEnv("INGEST_GITHUB_REPO", "o/r")
})

describe("feed runs", () => {
  it("is super admin only", async () => {
    auth.mockResolvedValue({ user: { id: "a", role: "ADMIN" } })
    expect((await RUNS_GET()).status).toBe(403)
    expect((await RUNS_POST(req({}))).status).toBe(403)
    expect((await CANCEL(req({ id: 1 }))).status).toBe(403)
    expect((await BULK(req({ ids: ["f1"], action: "enable" }))).status).toBe(403)
  })

  it("reports when no GitHub token is set", async () => {
    vi.stubEnv("INGEST_GITHUB_TOKEN", "")
    expect(await (await RUNS_GET()).json()).toMatchObject({ configured: false, runs: [] })
    expect((await RUNS_POST(req({}))).status).toBe(400)
  })

  it("starts the feeds workflow as a manual run", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    const res = await RUNS_POST(req({ allSources: true }))
    expect(res.status).toBe(200)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.github.com/repos/o/r/actions/workflows/private-job-feeds.yml/dispatches")
    expect(JSON.parse(init.body)).toEqual({ ref: "main", inputs: { manual: "true", all_sources: "true" } })
    expect(writeAuditLog).toHaveBeenCalled()
  })

  it("rejects a bad run id", async () => {
    expect((await CANCEL(req({ id: "x" }))).status).toBe(400)
  })
})

describe("bulk", () => {
  it("switches many sources at once", async () => {
    prismaMock.privateJobFeed.updateMany.mockResolvedValue({ count: 2 })
    const res = await BULK(req({ ids: ["f1", "f2"], action: "disable" }))
    expect(await res.json()).toMatchObject({ success: true, updated: 2 })
    expect(prismaMock.privateJobFeed.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["f1", "f2"] } }, data: { enabled: false } })
  })

  it("rejects unknown actions", async () => {
    expect((await BULK(req({ ids: ["f1"], action: "drop" }))).status).toBe(400)
  })
})
