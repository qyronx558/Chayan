import { beforeEach, describe, expect, it, vi } from "vitest"

const { prismaMock, rateLimit, verifyTOTP } = vi.hoisted(() => ({
  prismaMock: { twoFactorBackupCode: { updateMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() }, $transaction: vi.fn() },
  rateLimit: vi.fn(),
  verifyTOTP: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit }))
vi.mock("@/lib/totp", () => ({ verifyTOTP }))

import { checkSecondFactor, createBackupCode, hashBackupCode, looksLikeBackupCode, openNote, replaceBackupCodes, sealNote } from "@/lib/two-factor"

const user = { id: "u1", secret: "S" }

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("AUTH_SECRET", "test-secret")
  rateLimit.mockResolvedValue({ ok: true, retryAfter: 0 })
})

describe("backup codes", () => {
  it("are readable, random and recognised with or without dashes", () => {
    const code = createBackupCode()
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){2}$/)
    expect(createBackupCode()).not.toBe(code)
    expect(looksLikeBackupCode(code.replace(/-/g, "").toLowerCase())).toBe(true)
    expect(looksLikeBackupCode("123456")).toBe(false)
  })

  it("hash the same however they are typed, but differently per account", async () => {
    expect(await hashBackupCode("u1", "abcd-efgh jkmn")).toBe(await hashBackupCode("u1", "ABCDEFGHJKMN"))
    expect(await hashBackupCode("u2", "ABCDEFGHJKMN")).not.toBe(await hashBackupCode("u1", "ABCDEFGHJKMN"))
  })

  it("are stored only as hashes and replace the old set", async () => {
    const codes = await replaceBackupCodes("u1")
    expect(new Set(codes).size).toBe(10)
    expect(prismaMock.twoFactorBackupCode.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } })
    const stored = JSON.stringify(prismaMock.twoFactorBackupCode.createMany.mock.calls)
    for (const code of codes) expect(stored).not.toContain(code)
  })
})

describe("checkSecondFactor", () => {
  it("accepts a right app code once", async () => {
    verifyTOTP.mockResolvedValue(true)
    expect(await checkSecondFactor(user, "123 456")).toBe("app")
    rateLimit.mockResolvedValue({ ok: false, retryAfter: 60 })
    expect(await checkSecondFactor(user, "123456")).toBeNull()
  })

  it("refuses wrong, empty and odd input", async () => {
    verifyTOTP.mockResolvedValue(false)
    for (const input of ["123456", "", undefined, null, 123456, "hello"]) expect(await checkSecondFactor(user, input)).toBeNull()
    expect(prismaMock.twoFactorBackupCode.updateMany).not.toHaveBeenCalled()
  })

  it("accepts an unused backup code only", async () => {
    prismaMock.twoFactorBackupCode.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
    expect(await checkSecondFactor(user, "ABCD-EFGH-JKMN")).toBe("backup")
    expect(await checkSecondFactor(user, "ABCD-EFGH-JKMN")).toBeNull()
    expect(prismaMock.twoFactorBackupCode.updateMany.mock.calls[0][0].where).toMatchObject({ userId: "u1", usedAt: null })
  })
})

describe("signed notes", () => {
  it("open only for their own purpose", async () => {
    const note = await sealNote("two-factor-challenge", { userId: "u1" }, 300)
    expect(await openNote("two-factor-challenge", note)).toMatchObject({ userId: "u1" })
    expect(await openNote("two-factor-new-phone", note)).toBeNull()
    expect(await openNote("two-factor-challenge", `${note}x`)).toBeNull()
    expect(await openNote("two-factor-challenge", undefined)).toBeNull()
  })

  it("expire", async () => {
    const note = await sealNote("two-factor-challenge", { userId: "u1" }, -60)
    expect(await openNote("two-factor-challenge", note)).toBeNull()
  })
})
