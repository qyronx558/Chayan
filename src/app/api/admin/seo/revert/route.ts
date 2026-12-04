import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoError, seoGuard } from "@/lib/seo/api"
import { revertChange } from "@/lib/seo/overrides"

export const dynamic = "force-dynamic"

const schema = z.object({ logId: z.string().min(1).max(60) })

/** Restore a page's SEO overrides to the state before a logged change. */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest("logId is required")
  try {
    const { audit } = await revertChange(parsed.data.logId, g.user.id)
    return NextResponse.json({ success: true, audit })
  } catch (e) {
    return seoError(e, "Revert failed")
  }
}
