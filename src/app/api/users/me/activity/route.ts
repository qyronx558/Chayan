import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { toErrorResponse } from "@/lib/errors"
import { logAndReturn } from "@/lib/log-fallback"

type AnyClient = Record<string, {
  findMany: (a: unknown) => Promise<Array<Record<string, unknown>>>
}>

/** One sortable format, whichever table a row comes from. */
const isoDate = (value: unknown) => new Date((value as Date | string | undefined) ?? Date.now()).toISOString()

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    const db = prisma as unknown as AnyClient
    let events: Array<Record<string, unknown>> = []
    try {
      if (db.auditEvent) {
        events = await db.auditEvent.findMany({
          where: { OR: [{ actorId: session.user.id }, { entityType: "User", entityId: session.user.id }] },
          orderBy: { createdAt: "desc" }, take: 20,
        })
      } else if (db.log) {
        const logs = await db.log.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 20 })
        events = logs.map((l) => ({ id: l["id"], summary: l["details"] ?? `${l["action"]} ${l["entity"]}`, createdAt: l["createdAt"], action: l["action"] }))
      }
    } catch { events = [] }
    let attempts: Array<Record<string, unknown>> = []
    try {
      if (db.loginAttempt) {
        attempts = await db.loginAttempt.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 10 })
      }
    } catch { attempts = [] }
    const usedCodes = await prisma.twoFactorBackupCode
      .findMany({ where: { userId: session.user.id, usedAt: { not: null } }, orderBy: { usedAt: "desc" }, take: 10, select: { id: true, usedAt: true } })
      .catch(logAndReturn("api/users/me/activity", []))
    events.push(...usedCodes.map((c) => ({ id: c.id, summary: "Backup code used", createdAt: c.usedAt })))
    return NextResponse.json({
      success: true,
      data: {
        events: events.map((e) => ({
          id: String(e["id"] ?? ""),
          summary: String(e["summary"] ?? e["details"] ?? "Activity"),
          createdAt: isoDate(e["createdAt"]),
          action: e["action"] ? String(e["action"]) : undefined,
        })),
        signIns: attempts.map((a) => ({
          id: String(a["id"] ?? ""),
          success: a["success"] === true,
          device: a["device"] ? String(a["device"]) : "Unknown device",
          createdAt: isoDate(a["createdAt"]),
        })),
      },
    })
  } catch (error) {
    return toErrorResponse(error, "Failed to load activity")
  }
}
