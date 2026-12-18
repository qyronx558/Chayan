import { randomBytes } from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { writeAuditEvent } from "@/lib/audit"
import { toErrorResponse } from "@/lib/errors"
import { prisma } from "@/lib/prisma"
import { MIGRATION_REQUIRED_MESSAGE, isSchemaMismatchError } from "@/lib/prisma-errors"
import { rateLimit, TOO_MANY_ATTEMPTS } from "@/lib/rate-limit"
import { isAdmin } from "@/lib/roles"
import { base32Encode, verifyTOTP } from "@/lib/totp"
import { checkSecondFactor, countBackupCodes, openNote, replaceBackupCodes, sealNote } from "@/lib/two-factor"
import { logAndReturn } from "@/lib/log-fallback"

const ISSUER = "ChayanJobs"
const NEW_PHONE_SECONDS = 15 * 60

type Action = "setup" | "verify" | "disable" | "backup-codes"

interface Member {
  id: string
  email: string
  role: string
  twoFactorEnabled: boolean
  twoFactorSecret: string | null
}

const ok = (data: unknown) => NextResponse.json({ success: true, data })
const refuse = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

function audit(member: Member, summary: string) {
  return writeAuditEvent({ action: "UPDATE", entityType: "User", entityId: member.id, actorId: member.id, actorRole: member.role, summary, source: "API" }).catch(logAndReturn("api/users/me/two-factor", undefined))
}

function newSecret(email: string) {
  const secret = base32Encode(randomBytes(20))
  const issuer = encodeURIComponent(ISSUER)
  return { secret, otpauthUrl: `otpauth://totp/${issuer}:${encodeURIComponent(email)}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30` }
}

/** Changing two-step verification needs a code from the app or a backup code, never just an open session. */
const confirms = (member: Member, code: unknown) => (member.twoFactorSecret ? checkSecondFactor({ id: member.id, secret: member.twoFactorSecret }, code) : null)

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) return refuse("Unauthorized", 401)
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { twoFactorEnabled: true } })
    const enabled = user?.twoFactorEnabled === true
    return ok({ enabled, backupCodesLeft: enabled ? await countBackupCodes(session.user.id) : 0 })
  } catch (error) {
    if (isSchemaMismatchError(error)) return ok({ enabled: false, unavailable: true })
    return toErrorResponse(error, "Failed to load 2FA status")
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return refuse("Unauthorized", 401)
    const body = (await request.json().catch(() => ({}))) as { action?: Action; token?: unknown; setupToken?: unknown }

    const member = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, email: true, role: true, twoFactorEnabled: true, twoFactorSecret: true },
    })
    if (!member) return refuse("User not found", 404)

    if (typeof body.token === "string") {
      const limit = await rateLimit([{ key: `2fa-code:user:${member.id}`, max: 10, windowSec: 900 }])
      if (!limit.ok) return refuse(TOO_MANY_ATTEMPTS, 429)
    }

    switch (body.action) {
      case "setup":
        return member.twoFactorEnabled ? await startNewPhone(member, body.token) : await startSetup(member)
      case "verify":
        return member.twoFactorEnabled ? await finishNewPhone(member, body.token, body.setupToken) : await finishSetup(member, body.token)
      case "disable":
        return await disable(member, body.token)
      case "backup-codes":
        return await newBackupCodes(member, body.token)
      default:
        return refuse("Use the authenticator setup flow to change two-factor authentication")
    }
  } catch (error) {
    if (isSchemaMismatchError(error)) return refuse(MIGRATION_REQUIRED_MESSAGE, 503)
    return toErrorResponse(error, "Failed to update 2FA")
  }
}

async function startSetup(member: Member) {
  const { secret, otpauthUrl } = newSecret(member.email)
  // Only while it is off: an open session must not be able to replace a working secret.
  const { count } = await prisma.user.updateMany({ where: { id: member.id, twoFactorEnabled: false }, data: { twoFactorSecret: secret } })
  return count === 1 ? ok({ otpauthUrl, secret }) : refuse("Two-step verification is already on.")
}

async function finishSetup(member: Member, code: unknown) {
  if (!member.twoFactorSecret) return refuse("Start the setup first")
  if (typeof code !== "string" || !(await verifyTOTP(member.twoFactorSecret, code))) return refuse("Wrong code. Check your authenticator app and try again.")
  // Codes first: two-step verification is never on without a way back in.
  const backupCodes = await replaceBackupCodes(member.id)
  // The secret is part of the condition, so a setup restarted elsewhere cannot be switched on by this code.
  const { count } = await prisma.user.updateMany({ where: { id: member.id, twoFactorSecret: member.twoFactorSecret, twoFactorEnabled: false }, data: { twoFactorEnabled: true } })
  if (count !== 1) return refuse("The setup was restarted. Please try again.")
  await audit(member, "Two-step verification turned on")
  return ok({ enabled: true, backupCodes })
}

/** The current phone keeps working until the new one has given a right code. */
async function startNewPhone(member: Member, code: unknown) {
  if (!(await confirms(member, code))) return refuse("Wrong code")
  const { secret, otpauthUrl } = newSecret(member.email)
  return ok({ otpauthUrl, secret, setupToken: await sealNote("two-factor-new-phone", { userId: member.id, secret }, NEW_PHONE_SECONDS) })
}

async function finishNewPhone(member: Member, code: unknown, setupToken: unknown) {
  const note = await openNote("two-factor-new-phone", setupToken)
  if (note?.userId !== member.id || typeof note.secret !== "string") return refuse("The setup took too long. Please start again.")
  if (typeof code !== "string" || !(await verifyTOTP(note.secret, code))) return refuse("Wrong code. Check your authenticator app and try again.")
  const backupCodes = await replaceBackupCodes(member.id)
  await prisma.user.update({ where: { id: member.id }, data: { twoFactorSecret: note.secret } })
  await audit(member, "Two-step verification moved to a new phone")
  return ok({ enabled: true, backupCodes })
}

async function disable(member: Member, code: unknown) {
  if (isAdmin(member.role)) return refuse("Two-step verification is required for admins")
  if (!member.twoFactorEnabled) return ok({ enabled: false })
  if (!(await confirms(member, code))) return refuse("Wrong code")
  await prisma.$transaction([
    prisma.user.update({ where: { id: member.id }, data: { twoFactorEnabled: false, twoFactorSecret: null } }),
    prisma.twoFactorBackupCode.deleteMany({ where: { userId: member.id } }),
  ])
  await audit(member, "Two-step verification turned off")
  return ok({ enabled: false })
}

async function newBackupCodes(member: Member, code: unknown) {
  if (!member.twoFactorEnabled) return refuse("Turn on two-step verification first")
  if (!(await confirms(member, code))) return refuse("Wrong code")
  const backupCodes = await replaceBackupCodes(member.id)
  await audit(member, "New backup codes created")
  return ok({ enabled: true, backupCodes })
}

export async function DELETE() {
  const session = await auth()
  if (!session?.user?.id) return refuse("Unauthorized", 401)
  // Turning it off always needs a code (POST action "disable").
  return refuse("Enter your authenticator code to turn off two-step verification")
}
