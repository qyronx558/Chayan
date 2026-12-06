import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoError, seoGuard } from "@/lib/seo/api"
import { estimateCost } from "@/lib/seo-agent/estimate"
import { getAgentSettings } from "@/lib/seo-agent/settings"
import { previewPriority } from "@/lib/seo-agent/triage"

export const dynamic = "force-dynamic"

/** What the next run (and the whole queue) would cost. */
export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    return NextResponse.json({ success: true, ...(await estimateCost(await getAgentSettings())) })
  } catch (e) {
    return seoError(e)
  }
}

const w = z.number().min(0).max(10)
const schema = z.object({ weights: z.object({ impressions: w, views: w, quickWin: w, ai: w, velocity: w }) })

/** Live preview: the top pages triage would pick with these weights (no writes). */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid weights")
  try {
    return NextResponse.json({ success: true, pages: await previewPriority(await getAgentSettings(), parsed.data.weights) })
  } catch (e) {
    return seoError(e)
  }
}
