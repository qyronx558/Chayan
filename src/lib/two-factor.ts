import { decode, encode } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { isSchemaMismatchError } from "@/lib/prisma-errors"
import { rateLimit } from "@/lib/rate-limit"
import { verifyTOTP } from "@/lib/totp"

/**
 * The second step of signing in: authenticator codes, one-time backup codes,
 * and the short-lived proof that the first step (Google) was passed.
 *
 * Edge-safe on purpose (Web Crypto only): auth.ts is bundled into the middleware.
 */

export const BACKUP_CODE_COUNT = 10
const BACKUP_CODE_LENGTH = 12
/** 32 letters and digits without the pairs people mix up (0/O, 1/I). */
const BACKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

const TOTP_CODE = /^\d{6}$/
/** An authenticator code is accepted for up to 90 seconds; remember used ones for longer than that. */
const TOTP_REUSE_WINDOW_SEC = 120

export type SecondFactor = "app" | "backup"

const compact = (input: string) => input.replace(/[\s-]/g, "").toUpperCase()

/** Codes are shown as XXXX-XXXX-XXXX and accepted with or without the dashes. */
export function createBackupCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(BACKUP_CODE_LENGTH))
  const code = Array.from(bytes, (b) => BACKUP_ALPHABET[b % BACKUP_ALPHABET.length]).join("")
  return code.match(/.{4}/g)!.join("-")
}

export function looksLikeBackupCode(input: string): boolean {
  const code = compact(input)
  return code.length === BACKUP_CODE_LENGTH && [...code].every((c) => BACKUP_ALPHABET.includes(c))
}

export async function hashBackupCode(userId: string, code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${userId}:${compact(code)}`))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}

/** Makes a fresh set and cancels the old one. This is the only time the codes can be read. */
export async function replaceBackupCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, createBackupCode)
  const rows = await Promise.all(codes.map(async (code) => ({ userId, codeHash: await hashBackupCode(userId, code) })))
  await prisma.$transaction([prisma.twoFactorBackupCode.deleteMany({ where: { userId } }), prisma.twoFactorBackupCode.createMany({ data: rows })])
  return codes
}

export function countBackupCodes(userId: string): Promise<number> {
  return prisma.twoFactorBackupCode.count({ where: { userId, usedAt: null } })
}

async function spendBackupCode(userId: string, code: string): Promise<boolean> {
  try {
    // One conditional write, so two sign-ins at once cannot both use the code.
    const { count } = await prisma.twoFactorBackupCode.updateMany({
      where: { userId, codeHash: await hashBackupCode(userId, code), usedAt: null },
      data: { usedAt: new Date() },
    })
    return count === 1
  } catch (error) {
    if (isSchemaMismatchError(error)) return false
    throw error
  }
}

/** Checks a code from the app or a backup code. Null when it is wrong, already used or missing. */
export async function checkSecondFactor(user: { id: string; secret: string }, input: unknown): Promise<SecondFactor | null> {
  if (typeof input !== "string") return null
  const code = compact(input)
  if (TOTP_CODE.test(code)) {
    if (!(await verifyTOTP(user.secret, code))) return null
    const firstUse = await rateLimit([{ key: `2fa-used:${user.id}:${code}`, max: 1, windowSec: TOTP_REUSE_WINDOW_SEC }])
    return firstUse.ok ? "app" : null
  }
  return looksLikeBackupCode(code) && (await spendBackupCode(user.id, code)) ? "backup" : null
}

/* ── Signed notes ────────────────────────────────────────────────────────
 * Encrypted with AUTH_SECRET, like the session itself. The purpose is part of
 * the key, so one kind of note can never be used as another or as a session. */

type Purpose = "two-factor-challenge" | "two-factor-new-phone" | "mcp-client"

function authSecret(): string {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error("AUTH_SECRET is not set")
  return secret
}

export function sealNote(purpose: Purpose, content: Record<string, string>, maxAge: number): Promise<string> {
  return encode({ token: content, secret: authSecret(), salt: purpose, maxAge })
}

export async function openNote(purpose: Purpose, sealed: unknown): Promise<Record<string, unknown> | null> {
  if (typeof sealed !== "string" || !sealed) return null
  return decode({ token: sealed, secret: authSecret(), salt: purpose }).catch(() => null)
}

/** Holds "Google said yes for this account" until the second step is done. */
export const CHALLENGE_COOKIE = "cj.two-factor"
export const CHALLENGE_SECONDS = 5 * 60
