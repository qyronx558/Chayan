import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { linkToJob } from "@/lib/seo/content-ops"

export const dynamic = "force-dynamic"

const schema = z.object({
  kind: z.enum(["RESULT", "ADMIT_CARD", "ANSWER_KEY", "SYLLABUS"]),
  id: z.string().min(1).max(60),
  jobId: z.string().min(1).max(60),
})

/** Link a result / admit card / answer key / syllabus to its job (repairs the internal link chain). */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  try {
    const r = await linkToJob(parsed.data.kind, parsed.data.id, parsed.data.jobId)
    await seoAudit("SEO_LINK_JOB", parsed.data.kind, parsed.data.id, g.user.id, { jobId: parsed.data.jobId })
    return NextResponse.json({ success: true, ...r })
  } catch (e) {
    return seoError(e, "Link failed")
  }
}
