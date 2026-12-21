import { createHash } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"

const store = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], user: {} as Record<string, unknown> }))

const matches = vi.hoisted(() => {
  const isMatch = (row: Record<string, unknown>, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([field, wanted]) => {
      if (field === "OR") return (wanted as Record<string, unknown>[]).some((option) => isMatch(row, option))
      if (wanted && typeof wanted === "object" && "lt" in wanted) return row[field] != null && (row[field] as Date) < (wanted.lt as Date)
      return (row[field] ?? null) === wanted
    })
  return isMatch
})

vi.mock("@/lib/prisma", () => ({
  prisma: {
    mcpConnection: {
      create: async ({ data }: { data: Record<string, unknown> }) => store.rows.push({ id: `c${store.rows.length + 1}`, ...data }),
      findUnique: async ({ where }: { where: Record<string, unknown> }) => {
        const row = store.rows.find((candidate) => matches(candidate, where))
        return row ? { ...row, user: { ...store.user } } : null
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hits = store.rows.filter((row) => matches(row, where))
        hits.forEach((row) => Object.assign(row, data))
        return { count: hits.length }
      },
      deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
        store.rows = store.rows.filter((row) => !matches(row, where))
        return { count: 0 }
      },
    },
    $queryRaw: async () => [{ count: 1, expiresAt: new Date() }],
  },
}))
vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => null) }))

import { POST as callMcp } from "@/app/api/mcp/route"
import { POST as register } from "@/app/api/mcp/oauth/register/route"
import { POST as revoke } from "@/app/api/mcp/oauth/revoke/route"
import { POST as token } from "@/app/api/mcp/oauth/token/route"
import { GET as resourceMetadata } from "@/app/.well-known/oauth-protected-resource/api/mcp/route"
import { GET as serverMetadata } from "@/app/.well-known/oauth-authorization-server/route"
import { approveConnection } from "@/lib/mcp/oauth/connections"
import type { AuthorizeRequest } from "@/lib/mcp/oauth/authorize-request"

const CLAUDE = "https://claude.ai/api/mcp/auth_callback"
const VERIFIER = "v".repeat(64)
const MINUTE = 60_000

const post = (path: string, fields: Record<string, string>) =>
  new Request(`https://example.com${path}`, { method: "POST", body: new URLSearchParams(fields), headers: { "content-type": "application/x-www-form-urlencoded" } })

const callWith = (accessToken?: string, headers: Record<string, string> = {}) =>
  callMcp(
    new Request("https://example.com/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}), ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })
  )

async function registerClaude(): Promise<string> {
  const response = await register(new Request("https://example.com/r", { method: "POST", body: JSON.stringify({ redirect_uris: [CLAUDE] }) }))
  return (await response.json()).client_id
}

async function approve() {
  const clientId = await registerClaude()
  const request = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: CLAUDE,
    code_challenge: createHash("sha256").update(VERIFIER).digest("base64url"),
    code_challenge_method: "S256",
  } satisfies AuthorizeRequest
  return { clientId, code: await approveConnection("u1", request) }
}

const exchange = (clientId: string, code: string, changes: Record<string, string> = {}) =>
  token(post("/t", { grant_type: "authorization_code", client_id: clientId, code, redirect_uri: CLAUDE, code_verifier: VERIFIER, ...changes }))

const refresh = (clientId: string, refreshToken: string) => token(post("/t", { grant_type: "refresh_token", client_id: clientId, refresh_token: refreshToken }))

async function connect() {
  const { clientId, code } = await approve()
  const tokens = (await (await exchange(clientId, code)).json()) as { access_token: string; refresh_token: string }
  return { clientId, code, ...tokens }
}

beforeEach(() => {
  vi.useRealTimers()
  vi.stubEnv("CLAUDE_CONNECTOR_ENABLED", "true")
  store.rows = []
  store.user = { id: "u1", name: "Owner", email: "owner@example.com", role: "SUPER_ADMIN", twoFactorEnabled: true, passwordChangedAt: null }
})

describe("switched off", () => {
  it.each([
    ["the endpoint", () => callWith()],
    ["registration", () => register(new Request("https://example.com/r", { method: "POST" }))],
    ["tokens", () => token(post("/t", {}))],
    ["resource metadata", () => resourceMetadata()],
    ["server metadata", () => serverMetadata()],
  ])("hides %s", async (_name, request) => {
    vi.stubEnv("CLAUDE_CONNECTOR_ENABLED", "")
    expect((await request()).status).toBe(404)
  })
})

describe("signing in", () => {
  it("tells Claude where to sign in", async () => {
    const response = await callWith()
    expect(response.status).toBe(401)
    expect(response.headers.get("www-authenticate")).toContain('resource_metadata="https://example.com/.well-known/oauth-protected-resource/api/mcp"')
    expect(await (await resourceMetadata()).json()).toMatchObject({ resource: "https://example.com/api/mcp", authorization_servers: ["https://example.com"] })
  })

  it("does not register an app with another return address", async () => {
    const response = await register(new Request("https://example.com/r", { method: "POST", body: JSON.stringify({ redirect_uris: ["https://evil.example/cb"] }) }))
    expect(response.status).toBe(400)
  })

  it("gives a working connection and stores no readable token", async () => {
    const { access_token, refresh_token, code } = await connect()
    const response = await callWith(access_token)
    expect(response.status).toBe(200)
    const { result } = await response.json()
    expect(result.tools.map((tool: { name: string }) => tool.name)).toEqual(["admin_overview", "list_operations", "admin_read", "admin_write", "admin_delete"])
    const stored = JSON.stringify(store.rows)
    for (const secret of [access_token, refresh_token, code]) expect(stored).not.toContain(secret)
  })

  it.each([
    ["the wrong proof", { code_verifier: "w".repeat(64) }],
    ["no proof", { code_verifier: "" }],
    ["another return address", { redirect_uri: "http://localhost:1/callback" }],
    ["another app", { client_id: "someone-else" }],
  ])("refuses a code sent with %s, and burns it", async (_case, changes) => {
    const { clientId, code } = await approve()
    expect((await exchange(clientId, code, changes)).status).toBe(400)
    expect((await exchange(clientId, code)).status).toBe(400)
  })

  it("refuses a code after five minutes", async () => {
    const { clientId, code } = await approve()
    vi.useFakeTimers({ now: Date.now() + 6 * MINUTE, toFake: ["Date"] })
    expect((await exchange(clientId, code)).status).toBe(400)
  })

  it("ends the connection when a code is used twice", async () => {
    const { clientId, code, access_token } = await connect()
    expect((await exchange(clientId, code)).status).toBe(400)
    expect((await callWith(access_token)).status).toBe(401)
  })

  it("lets only one of two simultaneous exchanges succeed", async () => {
    const { clientId, code } = await approve()
    const statuses = (await Promise.all([exchange(clientId, code), exchange(clientId, code)])).map(({ status }) => status)
    expect(statuses.filter((status) => status === 200).length).toBeLessThanOrEqual(1)
  })
})

describe("refreshing", () => {
  it("replaces both tokens", async () => {
    const first = await connect()
    const second = await (await refresh(first.clientId, first.refresh_token)).json()
    expect(second.refresh_token).not.toBe(first.refresh_token)
    expect((await callWith(first.access_token)).status).toBe(401)
    expect((await callWith(second.access_token)).status).toBe(200)
  })

  it("ends the connection when an old refresh token turns up later", async () => {
    const first = await connect()
    const second = await (await refresh(first.clientId, first.refresh_token)).json()
    vi.useFakeTimers({ now: Date.now() + 2 * MINUTE, toFake: ["Date"] })
    const reused = await refresh(first.clientId, first.refresh_token)
    expect((await reused.json()).error).toBe("invalid_grant")
    expect((await callWith(second.access_token)).status).toBe(401)
  })

  it("only refuses it when two refreshes race", async () => {
    const first = await connect()
    const second = await (await refresh(first.clientId, first.refresh_token)).json()
    expect((await refresh(first.clientId, first.refresh_token)).status).toBe(400)
    expect((await callWith(second.access_token)).status).toBe(200)
  })

  it("refuses a refresh token from another app", async () => {
    const { refresh_token } = await connect()
    expect((await refresh("someone-else", refresh_token)).status).toBe(400)
  })

  it("stops after 90 days", async () => {
    const { clientId, refresh_token } = await connect()
    vi.useFakeTimers({ now: Date.now() + 91 * 24 * 60 * MINUTE, toFake: ["Date"] })
    expect((await refresh(clientId, refresh_token)).status).toBe(400)
  })
})

describe("losing access", () => {
  it.each([
    ["is no longer a super admin", { role: "ADMIN" }],
    ["changed the password", { passwordChangedAt: new Date(Date.now() + MINUTE) }],
    ["turned two-factor sign-in off", { twoFactorEnabled: false }],
  ])("refuses at once when the person %s", async (_case, change) => {
    const { access_token, refresh_token, clientId } = await connect()
    Object.assign(store.user, change)
    expect((await callWith(access_token)).status).toBe(401)
    expect((await refresh(clientId, refresh_token)).status).toBe(400)
  })

  it("refuses an access token after an hour", async () => {
    const { access_token } = await connect()
    vi.useFakeTimers({ now: Date.now() + 61 * MINUTE, toFake: ["Date"] })
    expect((await callWith(access_token)).status).toBe(401)
  })

  it("refuses after Claude disconnects itself", async () => {
    const { access_token, refresh_token } = await connect()
    expect((await revoke(post("/v", { token: refresh_token }))).status).toBe(200)
    expect((await callWith(access_token)).status).toBe(401)
  })

  it("lets nobody in when the database cannot confirm the person", async () => {
    const { access_token } = await connect()
    vi.spyOn(console, "error").mockImplementation(() => {})
    const { prisma } = await import("@/lib/prisma")
    vi.spyOn(prisma.mcpConnection, "findUnique").mockRejectedValueOnce(new Error("down"))
    expect((await callWith(access_token)).status).toBe(503)
  })

  it.each(["", "x", "cjmcp_access_short", `cjmcp_refresh_${"a".repeat(43)}`])("refuses the made-up token %j", async (made) => {
    expect((await callWith(made)).status).toBe(401)
  })

  it("refuses a page on another site", async () => {
    const { access_token } = await connect()
    expect((await callWith(access_token, { origin: "https://evil.example" })).status).toBe(403)
  })
})
