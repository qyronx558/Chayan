import { afterEach, describe, expect, it, vi } from "vitest"

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { seoSettings: { findUnique } } }))

import { createHash } from "node:crypto"
import { __setCredentialCache, cred, credSource, decryptValue, encryptValue, loadSeoCredentials, parseServiceAccount } from "@/lib/seo/credentials"
import { testConnection } from "@/lib/seo/connections"

const keyFor = (s: string) => createHash("sha256").update(`seo-credentials|${s}`).digest()
const kid = (s: string) => createHash("sha256").update(keyFor(s)).digest("hex").slice(0, 12)

afterEach(() => __setCredentialCache(null))

describe("SEO credentials", () => {
  it("round-trips AES-GCM and rejects tampering", () => {
    const key = keyFor("x")
    const blob = encryptValue("secret-123", key)
    expect(blob).not.toContain("secret")
    expect(decryptValue(blob, key)).toBe("secret-123")
    expect(() => decryptValue(blob, keyFor("other"))).toThrow()
  })

  it("panel value wins over env, env is the fallback", () => {
    vi.stubEnv("PERPLEXITY_API_KEY", "from-env")
    __setCredentialCache({})
    expect(cred("PERPLEXITY_API_KEY")).toBe("from-env")
    expect(credSource("PERPLEXITY_API_KEY")).toBe("env")
    __setCredentialCache({ PERPLEXITY_API_KEY: "from-panel" })
    expect(cred("PERPLEXITY_API_KEY")).toBe("from-panel")
    expect(credSource("PERPLEXITY_API_KEY")).toBe("panel")
  })

  it("loads and decrypts saved keys with CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "cron-1")
    findUnique.mockResolvedValue({ credentials: { v: 1, kid: kid("cron-1"), data: { OPENAI_API_KEY: encryptValue("sk-test", keyFor("cron-1")) } } })
    await loadSeoCredentials(true)
    expect(cred("OPENAI_API_KEY")).toBe("sk-test")
  })

  it("ignores keys encrypted with another CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "cron-2")
    vi.stubEnv("OPENAI_API_KEY", "")
    findUnique.mockResolvedValue({ credentials: { v: 1, kid: kid("cron-1"), data: { OPENAI_API_KEY: encryptValue("sk-test", keyFor("cron-1")) } } })
    await loadSeoCredentials(true)
    expect(cred("OPENAI_API_KEY")).toBeUndefined()
  })

  it("parses a service-account JSON file", () => {
    expect(parseServiceAccount(JSON.stringify({ client_email: "a@b.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----\n" }))).toMatchObject({ GSC_CLIENT_EMAIL: "a@b.iam.gserviceaccount.com" })
    expect(parseServiceAccount("not json")).toBeNull()
    expect(parseServiceAccount("{}")).toBeNull()
  })
})

describe("connection tests", () => {
  it("telegram: lists chats when no chat id is saved", async () => {
    __setCredentialCache({ TELEGRAM_BOT_TOKEN: "123:abc" })
    vi.stubEnv("TELEGRAM_CHAT_ID", "")
    const fetchFn = vi.fn(async (url: string) =>
      url.endsWith("/getMe")
        ? new Response("{}", { status: 200 })
        : new Response(JSON.stringify({ result: [{ message: { chat: { id: 42, first_name: "Amit" } } }, { channel_post: { chat: { id: -100, title: "Jobs channel" } } }] }))
    ) as unknown as typeof fetch
    const r = await testConnection("telegram", fetchFn)
    expect(r.chats).toEqual([
      { id: "42", title: "Amit" },
      { id: "-100", title: "Jobs channel" },
    ])
  })

  it("telegram: bad token gives a clear message", async () => {
    __setCredentialCache({ TELEGRAM_BOT_TOKEN: "bad" })
    const r = await testConnection("telegram", (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch)
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("BotFather") })
  })

  it("openai / gemini: ok on 200, provider message on error", async () => {
    __setCredentialCache({ OPENAI_API_KEY: "sk", GEMINI_API_KEY: "g" })
    expect((await testConnection("openai", (async () => new Response("{}")) as unknown as typeof fetch)).ok).toBe(true)
    const bad = await testConnection("gemini", (async () => new Response(JSON.stringify({ error: { message: "API key not valid" } }), { status: 400 })) as unknown as typeof fetch)
    expect(bad).toEqual({ ok: false, message: "API key not valid" })
  })

  it("missing keys never call the network", async () => {
    __setCredentialCache({})
    vi.stubEnv("PERPLEXITY_API_KEY", "")
    const fetchFn = vi.fn()
    expect((await testConnection("perplexity", fetchFn as unknown as typeof fetch)).ok).toBe(false)
    expect(fetchFn).not.toHaveBeenCalled()
  })
})
