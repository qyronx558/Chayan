import { describe, expect, it } from "vitest"
import { sealNote } from "@/lib/two-factor"
import { callbackUrl, readAuthorizeRequest } from "@/lib/mcp/oauth/authorize-request"
import { isAllowedRedirect, issueClientId } from "@/lib/mcp/oauth/clients"

const CLAUDE = "https://claude.ai/api/mcp/auth_callback"
const CHALLENGE = "a".repeat(43)

async function paramsFor(changes: Record<string, unknown> = {}) {
  return {
    response_type: "code",
    client_id: await issueClientId([CLAUDE]),
    redirect_uri: CLAUDE,
    code_challenge: CHALLENGE,
    code_challenge_method: "S256",
    state: "xyz",
    ...changes,
  }
}

describe("where a sign-in code may be sent", () => {
  it.each([CLAUDE, "http://localhost:51234/callback", "http://127.0.0.1:9/callback", "http://localhost/callback"])("allows %s", (uri) => {
    expect(isAllowedRedirect(uri)).toBe(true)
  })

  it.each([
    "https://evil.example/api/mcp/auth_callback",
    "https://claude.ai.evil.example/api/mcp/auth_callback",
    "https://claude.ai/api/mcp/auth_callback?next=https://evil.example",
    "https://claude.ai/other",
    "http://claude.ai/api/mcp/auth_callback",
    "http://localhost:1@evil.example/callback",
    "http://localhost.evil.example/callback",
    "http://localhost:1234/callback/../other",
    "javascript:alert(1)//callback",
    `${CLAUDE}\n`,
    "",
  ])("refuses %j", (uri) => {
    expect(isAllowedRedirect(uri)).toBe(false)
  })
})

describe("readAuthorizeRequest", () => {
  it("accepts a complete request from Claude", async () => {
    expect(await readAuthorizeRequest(await paramsFor())).toMatchObject({ redirect_uri: CLAUDE })
  })

  it("accepts another port on the same computer", async () => {
    const client_id = await issueClientId(["http://localhost:1111/callback"])
    expect(await readAuthorizeRequest(await paramsFor({ client_id, redirect_uri: "http://localhost:2222/callback" }))).not.toBeNull()
  })

  it.each([
    ["a return address the app did not register", { redirect_uri: "http://localhost:1/callback" }],
    ["a made-up client id", { client_id: "made-up" }],
    ["no PKCE challenge", { code_challenge: undefined }],
    ["plain PKCE", { code_challenge_method: "plain" }],
    ["a token instead of a code", { response_type: "token" }],
    ["another resource", { resource: "https://evil.example/api/mcp" }],
    ["a repeated parameter", { redirect_uri: [CLAUDE, "https://evil.example"] }],
  ])("refuses %s", async (_case, changes) => {
    expect(await readAuthorizeRequest(await paramsFor(changes))).toBeNull()
  })

  it("refuses a sealed note that was made for something else", async () => {
    const client_id = await sealNote("two-factor-challenge", { redirectUris: CLAUDE }, 60)
    expect(await readAuthorizeRequest(await paramsFor({ client_id }))).toBeNull()
  })

  it("sends the code back with the state and the issuer", async () => {
    const request = (await readAuthorizeRequest(await paramsFor()))!
    const url = new URL(callbackUrl(request, { code: "c1" }))
    expect(Object.fromEntries(url.searchParams)).toEqual({ code: "c1", state: "xyz", iss: "https://example.com" })
  })
})
