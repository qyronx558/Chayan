import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireSuperAdmin } from "@/lib/location-api"
import { writeAuditLog } from "@/lib/moderation"

export const dynamic = "force-dynamic"

const ACTIONS = {
  enable: { enabled: true },
  disable: { enabled: false },
  indiaOnly: { indiaOnly: true },
  everywhere: { indiaOnly: false },
} as const

const schema = z.object({
  ids: z.array(z.string().min(1).max(40)).min(1).max(500),
  action: z.enum(Object.keys(ACTIONS) as [keyof typeof ACTIONS, ...(keyof typeof ACTIONS)[]]),
})

/** POST { ids, action } → switch many sources on/off (or India-only) at once. */
export async function POST(request: NextRequest) {
  const g = await requireSuperAdmin("Only super admins can manage job feeds")
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 })
  const { ids, action } = parsed.data
  const { count } = await prisma.privateJobFeed.updateMany({ where: { id: { in: ids } }, data: ACTIONS[action] })
  await writeAuditLog({ action: "UPDATE", entity: "PrivateJobFeed", entityId: "bulk", userId: g.user.id, details: JSON.stringify({ action, count, ids: ids.slice(0, 50) }) })
  return NextResponse.json({ success: true, updated: count })
}
