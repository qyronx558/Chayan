import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { bulkTasks } from "@/lib/seo-agent/queue"

export const dynamic = "force-dynamic"

const schema = z.object({ action: z.enum(["pin", "unpin", "remove", "boost"]), ids: z.array(z.string().min(1).max(60)).min(1).max(500) })

export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  try {
    const done = await bulkTasks(parsed.data.action, parsed.data.ids)
    await seoAudit("SEO_AGENT_TASKS", "SeoAgentTask", parsed.data.action, g.user.id, { count: done })
    return NextResponse.json({ success: true, done })
  } catch (e) {
    return seoError(e)
  }
}
