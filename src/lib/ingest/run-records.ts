import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { urlHash } from "./normalize"

export interface SourceCheckResult {
  sourceId: string
  error: string | null
  hasNews: boolean
}

/** One statement for all sources of a run. */
export async function recordSourceHealth(checks: SourceCheckResult[], now: Date): Promise<void> {
  if (!checks.length) return
  // Without a zone, so the server's own time zone cannot shift it.
  const utc = now.toISOString().slice(0, -1)
  const rows = checks.map(({ sourceId, error, hasNews }) => Prisma.sql`(${sourceId}, ${utc}::timestamp, ${error ? null : utc}::timestamp, ${hasNews ? utc : null}::timestamp, ${error ? 1 : 0}, ${error?.slice(0, 500) ?? null})`)
  await prisma.$executeRaw`
    INSERT INTO "SourceHealth" ("sourceId", "lastCheckedAt", "lastOkAt", "lastNoticeAt", "failures", "lastError")
    VALUES ${Prisma.join(rows)}
    ON CONFLICT ("sourceId") DO UPDATE SET
      "lastCheckedAt" = EXCLUDED."lastCheckedAt",
      "lastOkAt" = COALESCE(EXCLUDED."lastOkAt", "SourceHealth"."lastOkAt"),
      "lastNoticeAt" = COALESCE(EXCLUDED."lastNoticeAt", "SourceHealth"."lastNoticeAt"),
      "failures" = CASE WHEN EXCLUDED."failures" = 0 THEN 0 ELSE "SourceHealth"."failures" + 1 END,
      "lastError" = EXCLUDED."lastError"`
}

export async function recordFailedNotices(notices: { sourceId: string; url: string; reason: string }[]): Promise<void> {
  for (const { sourceId, url, reason } of notices) {
    const failure = { status: "FAILED" as const, reason: reason.slice(0, 500) }
    await prisma.ingestItem.upsert({
      where: { urlHash: urlHash(url) },
      create: { ...failure, sourceId, url, urlHash: urlHash(url), kind: "unread" },
      update: { ...failure, attempts: { increment: 1 } },
    })
  }
}

export async function sourcesWithDueFollowUps(now: Date): Promise<string[]> {
  const watches = await prisma.followUpWatch.findMany({
    where: { doneAt: null, dueFrom: { lte: now }, dueUntil: { gte: now } },
    select: { sourceId: true },
    distinct: ["sourceId"],
  })
  return watches.map((watch) => watch.sourceId)
}
