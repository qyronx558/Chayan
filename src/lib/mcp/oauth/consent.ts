import { prisma } from "@/lib/prisma"
import { rateLimit } from "@/lib/rate-limit"
import { isSuperAdmin } from "@/lib/roles"
import { checkSecondFactor } from "@/lib/two-factor"

const ATTEMPTS = 8
const WINDOW_SEC = 15 * 60

export type Eligibility = "ready" | "not-super-admin" | "needs-two-factor"

export async function connectEligibility(userId: string): Promise<Eligibility> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, twoFactorEnabled: true, twoFactorSecret: true } })
  if (!user || !isSuperAdmin(user.role)) return "not-super-admin"
  return user.twoFactorEnabled && user.twoFactorSecret ? "ready" : "needs-two-factor"
}

export type CodeCheck = "right" | "wrong" | "too-many-attempts"

/** Asked again at the moment of approval, so a stolen browser session alone cannot connect Claude. */
export async function confirmWithSecondFactor(userId: string, code: unknown): Promise<CodeCheck> {
  const { ok } = await rateLimit([{ key: `mcp:consent:${userId}`, max: ATTEMPTS, windowSec: WINDOW_SEC }])
  if (!ok) return "too-many-attempts"
  const { twoFactorSecret } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { twoFactorSecret: true } })
  if (!twoFactorSecret) return "wrong"
  return (await checkSecondFactor({ id: userId, secret: twoFactorSecret }, code)) ? "right" : "wrong"
}
