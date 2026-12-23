import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const legacy = vi.fn()
const repaired = vi.fn()
vi.mock("@/lib/tls-chain", async (original) => ({
  ...(await original<typeof import("@/lib/tls-chain")>()),
  fetchWithLegacyTls: (...args: unknown[]) => legacy(...args),
  fetchWithRepairedChain: (...args: unknown[]) => repaired(...args),
}))

import { NextRequest } from "next/server"
import { GET as getProxy } from "@/app/api/proxy/route"
import { GET as getDoc } from "@/app/api/doc/route"
import { frameErrorStatus, safeFetch } from "@/lib/proxy"
import { UserFacingError } from "@/lib/user-facing-error"

// A public IP address, so no DNS lookup is needed.
const OFFICIAL = "https://93.184.216.34/notice"
const fetchMock = vi.fn()
const tlsError = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: { code } })
const request = (route: string) => new NextRequest(`https://chayanjobs.com/api/${route}?url=${encodeURIComponent(OFFICIAL)}`)

beforeEach(() => vi.stubGlobal("fetch", fetchMock))
afterEach(() => {
  vi.unstubAllGlobals()
  for (const mock of [fetchMock, legacy, repaired]) mock.mockReset()
})

describe("frameErrorStatus", () => {
  it("never uses a status Cloudflare replaces", () => {
    expect(frameErrorStatus(new UserFacingError("down", 502))).toBe(424)
    expect(frameErrorStatus(new Error("unexpected"))).toBe(424)
  })
  it("keeps client errors", () => {
    expect(frameErrorStatus(new UserFacingError("too large", 413))).toBe(413)
  })
})

describe("official site failures", () => {
  it.each([["proxy", getProxy], ["doc", getDoc]] as const)("/api/%s reports them to the shell", async (route, get) => {
    fetchMock.mockResolvedValue(new Response("down", { status: 503 }))
    const res = await get(request(route))
    expect(res.status).toBe(424)
    expect(await res.text()).toContain("cj-frame-error")
  })

  it("reports a page that would be blank instead of showing it", async () => {
    fetchMock.mockResolvedValue(
      new Response("<body><app-root></app-root><script src=main.js></script></body>", { headers: { "content-type": "text/html" } })
    )
    const res = await getProxy(request("proxy"))
    expect(res.status).toBe(422)
    expect(await res.text()).toContain("cj-frame-error")
  })
})

describe("safeFetch on old TLS", () => {
  it("retries with the older handshake", async () => {
    fetchMock.mockRejectedValue(tlsError("ERR_SSL_UNSAFE_LEGACY_RENEGOTIATION_DISABLED"))
    legacy.mockResolvedValue(new Response("ok"))
    const { res } = await safeFetch(OFFICIAL)
    expect(await res.text()).toBe("ok")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("does not relax anything for an expired certificate", async () => {
    fetchMock.mockRejectedValue(tlsError("CERT_HAS_EXPIRED"))
    await expect(safeFetch(OFFICIAL)).rejects.toThrow("fetch failed")
    expect(legacy).not.toHaveBeenCalled()
    expect(repaired).not.toHaveBeenCalled()
  })

  it("still repairs an incomplete certificate chain", async () => {
    fetchMock.mockRejectedValue(tlsError("UNABLE_TO_VERIFY_LEAF_SIGNATURE"))
    repaired.mockResolvedValue(new Response("ok"))
    await safeFetch(OFFICIAL)
    expect(repaired).toHaveBeenCalledTimes(1)
    expect(legacy).not.toHaveBeenCalled()
  })
})
