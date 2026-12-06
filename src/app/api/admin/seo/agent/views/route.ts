import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { badRequest, readJson, seoError, seoGuard } from "@/lib/seo/api"

export const dynamic = "force-dynamic"

/** Saved filter views, per user and per screen (inbox, queue, history). */
export async function GET(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const scope = req.nextUrl.searchParams.get("scope") ?? "inbox"
  try {
    const views = await prisma.seoAgentView.findMany({ where: { userId: g.user.id, scope }, orderBy: { createdAt: "asc" }, take: 30 })
    return NextResponse.json({ success: true, views })
  } catch (e) {
    return seoError(e)
  }
}

const schema = z.object({ scope: z.enum(["inbox", "queue", "history"]), name: z.string().trim().min(1).max(60), filters: z.record(z.string(), z.unknown()) })

export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid view")
  try {
    const count = await prisma.seoAgentView.count({ where: { userId: g.user.id, scope: parsed.data.scope } })
    if (count >= 30) return badRequest("You already have 30 saved views here")
    const view = await prisma.seoAgentView.create({ data: { userId: g.user.id, scope: parsed.data.scope, name: parsed.data.name, filters: parsed.data.filters as Prisma.InputJsonValue } })
    return NextResponse.json({ success: true, view })
  } catch (e) {
    return seoError(e)
  }
}

export async function DELETE(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const id = req.nextUrl.searchParams.get("id")
  if (!id) return badRequest("Missing id")
  try {
    await prisma.seoAgentView.deleteMany({ where: { id, userId: g.user.id } })
    return NextResponse.json({ success: true })
  } catch (e) {
    return seoError(e)
  }
}
