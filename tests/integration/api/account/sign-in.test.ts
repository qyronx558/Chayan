import { beforeEach, describe, expect, it, vi } from "vitest"

/* auth.ts hands its whole setup to NextAuth; catch it and call the parts directly. */
const { caught, prismaMock, jar, factor, sessions } = vi.hoisted(() => ({
  caught: {} as { config?: Record<string, never> },
  prismaMock: { user: { findUnique: vi.fn() } },
  jar: new Map<string, string>(),
  factor: vi.fn(),
  sessions: { isSessionLive: vi.fn(), recordSignIn: vi.fn(), revokeSession: vi.fn(), sessionIdOf: vi.fn(), startSession: vi.fn() },
}))
vi.mock("next-auth", () => ({
  default: (config: never) => {
    caught.config = config
    return {}
  },
  CredentialsSignin: class extends Error {},
}))
vi.mock("next-auth/providers/google", () => ({ default: () => ({ id: "google" }) }))
vi.mock("next-auth/providers/credentials", () => ({ default: (c: { id?: string }) => ({ id: "credentials", ...c }) }))
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: () => ({}) }))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/lib/user-sessions", () => sessions)
vi.mock("@/lib/auth-state", () => ({ loadAuthState: vi.fn(async () => null) }))
vi.mock("@/lib/rate-limit", () => ({ clientIp: () => null, loginRules: () => [], rateLimit: async () => ({ ok: true }) }))
vi.mock("@/lib/two-factor", async (original) => ({ ...(await original<object>()), checkSecondFactor: factor }))
vi.mock("bcryptjs", () => ({ compare: async (a: string, b: string) => a === b }))
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}))

import "@/lib/auth"

type Fn = (...args: unknown[]) => Promise<unknown>
const config = () => caught.config as unknown as { providers: { id: string; authorize: Fn }[]; callbacks: Record<string, Fn> }
const authorize = (id: string, input: object) => config().providers.find((p) => p.id === id)!.authorize(input, new Request("https://x.test"))
const account = (o = {}) => ({ id: "u1", email: "a@x.test", name: "A", password: "right", role: "USER", image: null, twoFactorEnabled: true, twoFactorSecret: "S", ...o })

beforeEach(() => {
  vi.resetAllMocks()
  jar.clear()
  vi.stubEnv("AUTH_SECRET", "test-secret")
})

describe("password sign-in", () => {
  const login = (o = {}) => authorize("credentials", { email: "a@x.test", password: "right", ...o })

  it("needs the second step when it is on", async () => {
    prismaMock.user.findUnique.mockResolvedValue(account())
    factor.mockResolvedValueOnce(null)
    await expect(login()).rejects.toMatchObject({ code: "two_factor_invalid" })
    expect(sessions.recordSignIn).toHaveBeenCalledWith("u1", false, expect.anything())
    factor.mockResolvedValueOnce("app")
    expect(await login({ totpCode: "123456" })).toMatchObject({ id: "u1" })
  })

  it("stays locked when two-step is on but its secret is missing", async () => {
    prismaMock.user.findUnique.mockResolvedValue(account({ twoFactorSecret: null }))
    await expect(login({ totpCode: "123456" })).rejects.toMatchObject({ code: "two_factor_invalid" })
  })

  it("fails when the account cannot be read, instead of skipping the second step", async () => {
    prismaMock.user.findUnique.mockRejectedValueOnce(new Error("down")).mockResolvedValue(account({ twoFactorEnabled: undefined }))
    await expect(login()).rejects.toThrow("down")
  })

  it("records a wrong password", async () => {
    prismaMock.user.findUnique.mockResolvedValue(account())
    expect(await login({ password: "wrong" })).toBeNull()
    expect(sessions.recordSignIn).toHaveBeenCalledWith("u1", false, expect.anything())
  })
})

describe("Google sign-in", () => {
  const google = () => config().callbacks.signIn({ user: { id: "u1" }, account: { provider: "google", type: "oidc" } })

  it("goes straight in without two-step verification", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "USER", twoFactorEnabled: false })
    expect(await google()).toBe(true)
    expect(jar.size).toBe(0)
  })

  it("stops for the code, keeps the destination, and signs in only with a right code", async () => {
    jar.set("authjs.callback-url", "https://x.test/private-jobs?q=a")
    prismaMock.user.findUnique.mockResolvedValue(account())
    expect(await google()).toBe("/login?step=two-factor&callbackUrl=%2Fprivate-jobs%3Fq%3Da")

    factor.mockResolvedValueOnce(null)
    await expect(authorize("two-factor", { code: "000000" })).rejects.toMatchObject({ code: "two_factor_invalid" })
    factor.mockResolvedValueOnce("backup")
    expect(await authorize("two-factor", { code: "ABCD-EFGH-JKMN" })).toMatchObject({ id: "u1" })
    // Used up: the same step cannot be repeated without Google.
    await expect(authorize("two-factor", { code: "123456" })).rejects.toMatchObject({ code: "challenge_expired" })
  })

  it("needs the Google step first", async () => {
    await expect(authorize("two-factor", { code: "123456" })).rejects.toMatchObject({ code: "challenge_expired" })
    jar.set("cj.two-factor", "forged")
    await expect(authorize("two-factor", { code: "123456" })).rejects.toMatchObject({ code: "challenge_expired" })
    expect(factor).not.toHaveBeenCalled()
  })
})

describe("session token", () => {
  it("names its device row and ends when that device is signed out", async () => {
    sessions.startSession.mockResolvedValue("s1")
    const token = (await config().callbacks.jwt({ token: {}, user: { id: "u1", role: "USER" }, account: { provider: "google" } })) as object
    expect(token).toMatchObject({ id: "u1", sid: "s1" })
    sessions.isSessionLive.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    expect(await config().callbacks.jwt({ token })).toMatchObject({ id: "u1" })
    expect(await config().callbacks.jwt({ token })).toBeNull()
  })
})
