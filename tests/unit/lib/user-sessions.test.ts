import { beforeEach, describe, expect, it, vi } from "vitest"

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { userSession: { findUnique: vi.fn(), updateMany: vi.fn(), createMany: vi.fn() } },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import { describeDevice, isSessionLive, revokeSession, sessionIdOf } from "@/lib/user-sessions"

const headers = async () => new Headers({ "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36" })
const row = (o = {}) => ({ userId: "u1", revokedAt: null, lastActiveAt: new Date(), ...o })
let n = 0
/** Answers are cached for a while, so every case uses its own device. */
const device = () => ({ id: "u1", sid: `s${++n}` })

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

describe("describeDevice", () => {
  it.each([
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36", "Chrome on Windows"],
    ["Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0", "Edge on Windows"],
    ["Mozilla/5.0 (Linux; Android 15; Pixel) Chrome/140.0 Mobile Safari/537.36", "Chrome on Android"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1", "Safari on iPhone"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox on Mac"],
    ["curl/8", "Unknown device"],
    [null, "Unknown device"],
  ])("%s", (ua, name) => expect(describeDevice(ua)).toBe(name))
})

describe("isSessionLive", () => {
  it("accepts a known device and refuses a signed-out, missing or foreign one", async () => {
    const find = prismaMock.userSession.findUnique
    find.mockResolvedValueOnce(row())
    expect(await isSessionLive(device(), headers)).toBe(true)
    find.mockResolvedValueOnce(row({ revokedAt: new Date() }))
    expect(await isSessionLive(device(), headers)).toBe(false)
    find.mockResolvedValueOnce(null)
    expect(await isSessionLive(device(), headers)).toBe(false)
    find.mockResolvedValueOnce(row({ userId: "u2" }))
    expect(await isSessionLive(device(), headers)).toBe(false)
  })

  it("keeps people signed in when the database fails", async () => {
    prismaMock.userSession.findUnique.mockRejectedValueOnce(new Error("down"))
    expect(await isSessionLive(device(), headers)).toBe(true)
  })

  it("adopts a sign-in from before devices were recorded, unless the others were signed out", async () => {
    prismaMock.userSession.findUnique.mockResolvedValue(null)
    expect(await isSessionLive({ id: "u1", authAt: 1 }, headers)).toBe(true)
    expect(prismaMock.userSession.createMany.mock.calls[0][0].data[0]).toMatchObject({ userId: "u1", device: "Chrome on Windows" })

    prismaMock.userSession.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "cutoff_u1" })
    expect(await isSessionLive({ id: "u1", authAt: 2 }, headers)).toBe(false)
  })

  it("applies a sign-out at once, and only to the account's own devices", async () => {
    const token = device()
    prismaMock.userSession.findUnique.mockResolvedValueOnce(row())
    expect(await isSessionLive(token, headers)).toBe(true)
    prismaMock.userSession.updateMany.mockResolvedValueOnce({ count: 1 })
    expect(await revokeSession("u1", token.sid)).toBe(true)
    expect(prismaMock.userSession.updateMany.mock.calls[0][0].where).toMatchObject({ id: token.sid, userId: "u1" })
    prismaMock.userSession.findUnique.mockResolvedValueOnce(row({ revokedAt: new Date() }))
    expect(await isSessionLive(token, headers)).toBe(false)
  })
})

it("gives an older token the same id every time", async () => {
  expect(await sessionIdOf({ id: "u1", authAt: 5 })).toBe(await sessionIdOf({ id: "u1", authAt: 5 }))
  expect(await sessionIdOf({ id: "u1", authAt: 5 })).not.toBe(await sessionIdOf({ id: "u1", authAt: 6 }))
})
