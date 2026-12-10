import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { runSeoTasks } from "@/lib/seo/jobs"
import { sendWeeklyReport } from "@/lib/seo/report"
import { publicErrorMessage } from "@/lib/errors"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const schema = z.object({
  tasks: z.array(z.enum(["scan", "full-scan", "traffic", "ping", "trends", "report"])).min(1).max(4),
})

/**
 * "Run now" from the panel. Scans are capped at 1,500 pages so the call fits one function;
 * the scheduled run in GitHub Actions does the uncapped full scan.
 */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  try {
    const tasks = parsed.data.tasks
    const results = await runSeoTasks(tasks.filter((t) => t !== "report"), { maxDocs: 1500 })
    if (tasks.includes("report")) {
      // A manual report is always sent, even if one went out this week.
      const started = Date.now()
      try {
        results.report = { ok: true, ms: 0, result: await sendWeeklyReport(true) }
      } catch (e) {
        results.report = { ok: false, ms: 0, error: publicErrorMessage(e, "Report failed") }
      }
      results.report.ms = Date.now() - started
    }
    await seoAudit("SEO_RUN", "SeoSettings", "default", g.user.id, { tasks })
    return NextResponse.json({ success: Object.values(results).every((r) => r.ok), results })
  } catch (e) {
    return seoError(e, "Run failed")
  }
}
