import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { toErrorResponse } from "@/lib/errors"
import { requireSuperAdmin } from "@/lib/location-api"
import { writeAuditLog } from "@/lib/moderation"
import { isConnectorEnabled, mcpResource } from "@/lib/mcp/config"
import { disconnect, listConnections } from "@/lib/mcp/oauth/connections"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

const guard = () => requireSuperAdmin("Only super admins can connect Claude")

export async function GET() {
  const access = await guard()
  if (!access.ok) return access.response
  try {
    const [connections, owner] = await Promise.all([
      listConnections(access.user.id),
      prisma.user.findUniqueOrThrow({ where: { id: access.user.id }, select: { twoFactorEnabled: true } }),
    ])
    return NextResponse.json({ success: true, address: mcpResource(), enabled: isConnectorEnabled(), hasTwoFactor: owner.twoFactorEnabled, connections })
  } catch (error) {
    return toErrorResponse(error, "Could not load your Claude connections")
  }
}

const disconnectSchema = z.object({ id: z.string().min(1).max(60) })

export async function DELETE(request: NextRequest) {
  const access = await guard()
  if (!access.ok) return access.response
  try {
    const parsed = disconnectSchema.safeParse({ id: request.nextUrl.searchParams.get("id") })
    if (!parsed.success) return NextResponse.json({ success: false, error: "Choose a connection" }, { status: 400 })
    const { id } = parsed.data
    if (!(await disconnect(access.user.id, id))) return NextResponse.json({ success: false, error: "This connection has already ended" }, { status: 404 })
    await writeAuditLog({ action: "CLAUDE_DISCONNECT", entity: "Claude", entityId: id, userId: access.user.id, details: "Disconnected Claude" })
    return NextResponse.json({ success: true })
  } catch (error) {
    return toErrorResponse(error, "Could not disconnect")
  }
}
