import { prisma } from "@/lib/prisma"
import { isSchemaMismatchError } from "@/lib/prisma-errors"
import { clientIp } from "@/lib/rate-limit"

/**
 * The devices an account is signed in on. Sign-in uses JWTs, which cannot be
 * taken back by themselves, so each one names a UserSession row (`sid`) and is
 * refused once that row is revoked or gone.
 *
 * Any database failure leaves the session untouched: an outage must not sign
 * everyone out.
 *
 * Edge-safe on purpose (Web Crypto only): auth.ts is bundled into the middleware.
 */

const CACHE_MS = 30_000
const TOUCH_EVERY_MS = 10 * 60_000
const DAY_MS = 86_400_000
/** Sessions last 30 days without a visit, so older rows belong to nobody. */
export const SESSION_DAYS = 30
const KEEP_ROWS_DAYS = 60
const KEEP_ATTEMPTS_DAYS = 90

/** The JWT: `id` is the account, `sid` its UserSession row, `authAt` the sign-in time. */
export type SessionToken = Record<string, unknown>

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS)

const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
]

const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "Chromebook"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/Linux/, "Linux"],
]

/** "Chrome on Windows". */
export function describeDevice(userAgent: string | null | undefined): string {
  const ua = userAgent ?? ""
  const browser = BROWSERS.find(([pattern]) => pattern.test(ua))?.[1]
  const system = SYSTEMS.find(([pattern]) => pattern.test(ua))?.[1]
  if (browser && system) return `${browser} on ${system}`
  return browser ?? system ?? "Unknown device"
}

/** "Pune, IN", from headers only Vercel itself can set. Null anywhere else. */
export function describeLocation(headers: Headers): string | null {
  if (!process.env.VERCEL) return null
  const country = headers.get("x-vercel-ip-country")
  let city = headers.get("x-vercel-ip-city")
  try {
    city = city && decodeURIComponent(city)
  } catch {
    city = null
  }
  return [city, country].filter(Boolean).join(", ").slice(0, 100) || null
}

const deviceFields = (headers: Headers) => ({
  device: describeDevice(headers.get("user-agent")),
  ip: clientIp({ headers }),
  userAgent: headers.get("user-agent")?.slice(0, 500) ?? null,
})

/** Records a new sign-in and returns the id its token must carry. Null when it could not be stored. */
export async function startSession(userId: string, headers: Headers): Promise<string | null> {
  try {
    const row = await prisma.userSession.create({ data: { userId, ...deviceFields(headers), location: describeLocation(headers) }, select: { id: true } })
    await prisma.userSession.deleteMany({ where: { userId, lastActiveAt: { lt: daysAgo(KEEP_ROWS_DAYS) } } })
    return row.id
  } catch (error) {
    console.error("[user-sessions] sign-in not recorded:", error)
    return null
  }
}

export async function recordSignIn(userId: string, success: boolean, headers: Headers): Promise<void> {
  try {
    await prisma.loginAttempt.create({ data: { userId, success, ...deviceFields(headers) } })
    if (success) await prisma.loginAttempt.deleteMany({ where: { userId, createdAt: { lt: daysAgo(KEEP_ATTEMPTS_DAYS) } } })
  } catch (error) {
    console.error("[user-sessions] sign-in attempt not recorded:", error)
  }
}

/* Tokens from before devices were recorded have no `sid`. They get a fixed id
 * made from the account and the sign-in time, so each still maps to one row. */

async function olderTokenId(userId: string, authAt: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${userId}:${String(authAt ?? "")}`))
  return `older_${Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("")}`
}

/** Marks that this account signed out its other devices, including older tokens not seen yet. */
const cutoffId = (userId: string) => `cutoff_${userId}`

export async function sessionIdOf(token: SessionToken): Promise<string | null> {
  if (typeof token.sid === "string") return token.sid
  return typeof token.id === "string" ? olderTokenId(token.id, token.authAt) : null
}

const cache = new Map<string, { at: number; live: boolean }>()

/** False only when this device was signed out. */
export async function isSessionLive(token: SessionToken, getHeaders: () => Promise<Headers>): Promise<boolean> {
  const id = await sessionIdOf(token)
  if (!id || typeof token.id !== "string") return true
  const now = Date.now()
  const hit = cache.get(id)
  if (hit && now - hit.at < CACHE_MS) return hit.live

  let live = true
  try {
    live = await readSession(id, token.id, typeof token.sid !== "string", getHeaders)
  } catch (error) {
    if (!isSchemaMismatchError(error)) console.error("[user-sessions] session not checked:", error)
  }
  if (cache.size > 5000) cache.clear()
  cache.set(id, { at: now, live })
  return live
}

async function readSession(id: string, userId: string, older: boolean, getHeaders: () => Promise<Headers>): Promise<boolean> {
  const row = await prisma.userSession.findUnique({ where: { id }, select: { userId: true, revokedAt: true, lastActiveAt: true } })
  if (row) {
    if (row.revokedAt || row.userId !== userId) return false
    if (Date.now() - row.lastActiveAt.getTime() > TOUCH_EVERY_MS) {
      await prisma.userSession.updateMany({ where: { id, revokedAt: null }, data: { lastActiveAt: new Date() } })
    }
    return true
  }
  if (!older) return false
  if (await prisma.userSession.findUnique({ where: { id: cutoffId(userId) }, select: { id: true } })) return false
  const headers = await getHeaders()
  await prisma.userSession.createMany({ data: [{ id, userId, ...deviceFields(headers), location: describeLocation(headers) }], skipDuplicates: true })
  return true
}

export function listSessions(userId: string) {
  return prisma.userSession.findMany({
    where: { userId, revokedAt: null, lastActiveAt: { gte: daysAgo(SESSION_DAYS) } },
    orderBy: { lastActiveAt: "desc" },
    take: 20,
    select: { id: true, device: true, location: true, lastActiveAt: true },
  })
}

/** Signs one device out. False when this account has no such device. */
export async function revokeSession(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.userSession.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } })
  cache.delete(id)
  return count > 0
}

export async function revokeOtherSessions(userId: string, currentId: string | null): Promise<void> {
  const revokedAt = new Date()
  const cutoff = cutoffId(userId)
  await prisma.$transaction([
    prisma.userSession.updateMany({ where: { userId, revokedAt: null, ...(currentId ? { id: { not: currentId } } : {}) }, data: { revokedAt } }),
    // Kept for as long as an older token can still exist (see KEEP_ROWS_DAYS).
    prisma.userSession.upsert({ where: { id: cutoff }, create: { id: cutoff, userId, revokedAt }, update: { revokedAt, lastActiveAt: revokedAt } }),
  ])
  cache.clear()
}
