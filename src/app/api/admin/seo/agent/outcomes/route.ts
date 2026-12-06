import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { seoError, seoGuard } from "@/lib/seo/api"

export const dynamic = "force-dynamic"

/** Impact report: outcome mix and score lift by agent and by content type. */
export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const [byAgent, byType, timeline] = await Promise.all([
      prisma.$queryRawUnsafe<{ key: string; applied: number; improved: number; neutral: number; regressed: number; measuring: number; reverted: number; seo: number | null; ai: number | null; clicks0: number; clicks1: number }[]>(
        `SELECT "agent" AS key, ${COLS} FROM "SeoAgentProposal" WHERE "status" IN ('APPLIED', 'REVERTED') GROUP BY "agent"`
      ),
      prisma.$queryRawUnsafe<{ key: string; applied: number; improved: number; neutral: number; regressed: number; measuring: number; reverted: number; seo: number | null; ai: number | null; clicks0: number; clicks1: number }[]>(
        `SELECT "entityType" AS key, ${COLS} FROM "SeoAgentProposal" WHERE "status" IN ('APPLIED', 'REVERTED') GROUP BY "entityType"`
      ),
      prisma.$queryRawUnsafe<{ week: string; applied: number; improved: number; regressed: number }[]>(
        `SELECT to_char(date_trunc('week', "appliedAt"), 'YYYY-MM-DD') AS week, COUNT(*)::int AS applied,
           COUNT(*) FILTER (WHERE "outcomeLabel" = 'improved')::int AS improved, COUNT(*) FILTER (WHERE "outcomeLabel" = 'regressed')::int AS regressed
         FROM "SeoAgentProposal" WHERE "appliedAt" > now() - interval '26 weeks' GROUP BY 1 ORDER BY 1`
      ),
    ])
    return NextResponse.json({ success: true, byAgent, byType, timeline })
  } catch (e) {
    return seoError(e)
  }
}

const COLS = `COUNT(*)::int AS applied,
  COUNT(*) FILTER (WHERE "outcomeLabel" = 'improved')::int AS improved,
  COUNT(*) FILTER (WHERE "outcomeLabel" = 'neutral')::int AS neutral,
  COUNT(*) FILTER (WHERE "outcomeLabel" = 'regressed')::int AS regressed,
  COUNT(*) FILTER (WHERE "status" = 'APPLIED' AND "outcomeAt" IS NULL)::int AS measuring,
  COUNT(*) FILTER (WHERE "status" = 'REVERTED')::int AS reverted,
  AVG("seoAfter" - "seoBefore")::float8 AS seo,
  AVG("aiAfter" - "aiBefore")::float8 AS ai,
  COALESCE(SUM(("baseline"->>'gscClicks')::float8) FILTER (WHERE "outcomeAt" IS NOT NULL), 0)::float8 AS clicks0,
  COALESCE(SUM(("outcome"->>'gscClicks')::float8) FILTER (WHERE "outcomeAt" IS NOT NULL), 0)::float8 AS clicks1`
