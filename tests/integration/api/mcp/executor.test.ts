import { beforeEach, describe, expect, it, vi } from "vitest"

const db = vi.hoisted(() => ({
  log: { create: vi.fn() },
  job: { findUnique: vi.fn() },
  $queryRaw: vi.fn(),
}))
const routes = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), remove: vi.fn(), bulk: vi.fn() }))
const seen = vi.hoisted(() => ({ roles: [] as string[] }))

vi.mock("@/lib/prisma", () => ({ prisma: db }))
vi.mock("@/lib/auth", async () => {
  const { withConnectorSession } = await vi.importActual<typeof import("@/lib/mcp/actor")>("@/lib/mcp/actor")
  return { auth: withConnectorSession(async () => null) }
})
vi.mock("@/app/api/jobs/route", () => ({ GET: vi.fn(), POST: routes.create }))
vi.mock("@/app/api/jobs/[id]/route", () => ({ PUT: routes.update, DELETE: routes.remove }))
vi.mock("@/app/api/admin/bulk/route", () => ({ POST: routes.bulk }))

import { auth } from "@/lib/auth"
import { executeOperation, type OperationCall } from "@/lib/mcp/executor"
import type { ConnectorIdentity } from "@/lib/mcp/oauth/connections"

const identity = { connectionId: "c1", session: { user: { id: "u1", role: "SUPER_ADMIN" }, expires: "" } } as unknown as ConnectorIdentity
const run = (call: Partial<OperationCall> & { name: string }) => executeOperation({ kind: "read", input: {}, ...call }, identity)
const saved = (data: unknown) => async () => {
  seen.roles.push((await auth())?.user.role ?? "nobody")
  return Response.json({ success: true, data })
}

const JOB = { title: "Clerk recruitment 2026", slug: "clerk-2026", departmentId: "d1", categoryId: "k1" }

beforeEach(() => {
  vi.clearAllMocks()
  seen.roles = []
  db.$queryRaw.mockResolvedValue([{ count: 1, expiresAt: new Date(Date.now() + 1000) }])
  routes.create.mockImplementation(saved({ id: "j1", title: "Clerk", createdBy: { email: "a@b.co" } }))
  routes.update.mockImplementation(saved({ id: "j1" }))
  routes.remove.mockImplementation(saved(null))
})

describe("executeOperation", () => {
  it.each(["users.list", "referrals.list", "constructor", "__proto__", ""])("has nothing called %j", async (name) => {
    expect(await run({ name })).toMatchObject({ ok: false })
  })

  it("does not delete through the tool for changes", async () => {
    expect(await run({ name: "gov_jobs.delete", kind: "write", input: { id: "j1" } })).toEqual({ ok: false, error: '"gov_jobs.delete" must be called with admin_delete.' })
    expect(await run({ name: "gov_jobs.delete", kind: "read", input: { id: "j1" } })).toMatchObject({ ok: false })
    expect(routes.remove).not.toHaveBeenCalled()
  })

  it("writes the log entry before the change", async () => {
    expect(await run({ name: "gov_jobs.delete", kind: "delete", input: { id: "j1" } })).toMatchObject({ ok: true })
    expect(db.log.create.mock.calls[0][0].data).toMatchObject({ action: "CLAUDE_DELETE", entityId: "gov_jobs.delete", userId: "u1" })
    expect(db.log.create.mock.invocationCallOrder[0]).toBeLessThan(routes.remove.mock.invocationCallOrder[0])
  })

  it("changes nothing when the log entry cannot be written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    db.log.create.mockRejectedValueOnce(new Error("down"))
    expect(await run({ name: "gov_jobs.delete", kind: "delete", input: { id: "j1" } })).toMatchObject({ ok: false })
    expect(routes.remove).not.toHaveBeenCalled()
  })

  it("stops at the hourly limit", async () => {
    db.$queryRaw.mockResolvedValue([{ count: 16, expiresAt: new Date(Date.now() + 60_000) }])
    expect(await run({ name: "gov_jobs.delete", kind: "delete", input: { id: "j1" } })).toMatchObject({ ok: false, error: expect.stringContaining("limit") })
    expect(routes.remove).not.toHaveBeenCalled()
  })

  it("sends a new post to review unless publishing was asked for", async () => {
    await run({ name: "gov_jobs.create", kind: "write", input: { data: JOB } })
    await run({ name: "gov_jobs.create", kind: "write", input: { data: JOB, publish: true } })
    expect(seen.roles).toEqual(["ADMIN", "SUPER_ADMIN"])
  })

  it("does not return who created a post", async () => {
    const outcome = await run({ name: "gov_jobs.create", kind: "write", input: { data: JOB } })
    expect(outcome).toEqual({ ok: true, result: { success: true, data: { id: "j1", title: "Clerk" } } })
  })

  it("keeps the fields an edit does not name", async () => {
    db.job.findUnique.mockResolvedValue({ id: "j1", ...JOB, salary: "Level 4", createdById: "u9" })
    expect(await run({ name: "gov_jobs.update", kind: "write", input: { id: "j1", changes: { title: "Clerk recruitment 2027" } } })).toMatchObject({ ok: true })
    const body = await routes.update.mock.calls[0][0].json()
    expect(body).toMatchObject({ title: "Clerk recruitment 2027", slug: "clerk-2026", departmentId: "d1" })
    expect(body).not.toHaveProperty("createdById")
  })
})
