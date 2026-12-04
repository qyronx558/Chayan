import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoError, seoGuard } from "@/lib/seo/api"
import { runVisibilityChecks } from "@/lib/seo/visibility"

export const dynamic = "force-dynamic"
export const maxDuration = 120

const schema = z.object({ keywords: z.array(z.string().trim().min(2).max(200)).min(1).max(3).optional() })

/** Run AI visibility checks now (max 3 keywords per click so it fits one function call). */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse((await readJson(req)) ?? {})
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  try {
    const result = await runVisibilityChecks({ keywords: parsed.data.keywords, perRun: 3, force: true })
    return NextResponse.json({ success: true, result })
  } catch (e) {
    return seoError(e, "Visibility check failed")
  }
}
