import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { applyProposal, rejectProposal } from "@/lib/seo-agent/apply"
import { publicErrorMessage } from "@/lib/errors"

export const dynamic = "force-dynamic"
export const maxDuration = 120

const schema = z.object({ decision: z.enum(["approve", "reject"]), ids: z.array(z.string().min(1).max(60)).min(1).max(100), reason: z.string().trim().max(500).optional() })

/** Bulk approve (applies each, skipping any that fail a check or went stale) or reject. */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  const { decision, ids, reason } = parsed.data
  const started = Date.now()
  let done = 0
  const errors: string[] = []
  try {
    for (const id of ids) {
      // Stay inside the function's time limit; the rest can be approved in the next batch.
      if (Date.now() - started > 100_000) {
        errors.push(`${ids.length - done - errors.length} left for the next batch (time limit)`)
        break
      }
      try {
        if (decision === "reject") {
          await rejectProposal(id, g.user.id, reason)
          done++
        } else {
          const r = await applyProposal(id, { actorId: g.user.id })
          if (r.ok) done++
          else errors.push(r.error)
        }
      } catch (e) {
        errors.push(publicErrorMessage(e, "Could not update this item"))
      }
    }
    await seoAudit(decision === "approve" ? "SEO_AGENT_BULK_APPROVE" : "SEO_AGENT_BULK_REJECT", "SeoAgentProposal", "bulk", g.user.id, { requested: ids.length, done, errors: errors.slice(0, 10) })
    return NextResponse.json({ success: true, done, errors })
  } catch (e) {
    return seoError(e)
  }
}
