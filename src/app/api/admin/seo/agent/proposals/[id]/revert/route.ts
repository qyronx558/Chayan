import { NextRequest, NextResponse } from "next/server"
import { seoError, seoGuard } from "@/lib/seo/api"
import { revertProposal } from "@/lib/seo-agent/apply"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/** Restore what an applied change replaced (also counts against the agent's autopilot record). */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const { id } = await params
  try {
    await revertProposal(id, g.user.id)
    return NextResponse.json({ success: true })
  } catch (e) {
    if (e instanceof Error && !(e as { code?: string }).code) return NextResponse.json({ success: false, error: e.message }, { status: 400 })
    return seoError(e, "Could not revert")
  }
}
