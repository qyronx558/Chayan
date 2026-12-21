import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { writeAuditEvent } from "@/lib/audit"
import { toErrorResponse } from "@/lib/errors"
import { describeDevice, listSessions, revokeOtherSessions, revokeSession } from "@/lib/user-sessions"
import { logAndReturn } from "@/lib/log-fallback"
import { disconnectAll } from "@/lib/mcp/oauth/connections"

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })

    const currentId = session.sessionId ?? "current"
    const rows = await listSessions(session.user.id)
    const current = rows.find((r) => r.id === currentId)
    return NextResponse.json({
      success: true,
      data: [
        {
          id: currentId,
          device: describeDevice(request.headers.get("user-agent")),
          location: current?.location ?? null,
          lastActiveAt: new Date(),
          current: true,
        },
        ...rows.filter((r) => r !== current).map((r) => ({ ...r, current: false })),
      ],
    })
  } catch (error) {
    return toErrorResponse(error, "Failed to load sessions")
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    const body = (await request.json().catch(() => ({}))) as { id?: unknown; exceptCurrent?: unknown }
    const user = session.user

    const audit = (summary: string) =>
      writeAuditEvent({ action: "UPDATE", entityType: "User", entityId: user.id, actorId: user.id, actorRole: user.role, summary, source: "API" }).catch(logAndReturn("api/users/me/sessions", undefined))

    if (body.exceptCurrent === true) {
      await revokeOtherSessions(user.id, session.sessionId ?? null)
      await disconnectAll(user.id)
      await audit("Signed out other devices")
      return NextResponse.json({ success: true, data: null })
    }

    if (typeof body.id !== "string" || !body.id || body.id === "current" || body.id === session.sessionId) {
      return NextResponse.json({ success: false, error: "Cannot sign out the current session here" }, { status: 400 })
    }
    if (!(await revokeSession(user.id, body.id))) {
      return NextResponse.json({ success: false, error: "This device is already signed out" }, { status: 404 })
    }
    await audit("Signed out a device")
    return NextResponse.json({ success: true, data: { id: body.id } })
  } catch (error) {
    return toErrorResponse(error, "Failed to sign out session")
  }
}
