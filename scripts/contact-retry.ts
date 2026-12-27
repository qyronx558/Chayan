/** Sends contact messages again whose notification failed. The site is only called when one is waiting. */
import "./ingest/env"
import { prisma } from "../src/lib/prisma"
import { isStartedDirectly, runStandalone } from "./agents/standalone"
import type { ShiftTask } from "./agents/task"
import { siteOrigin } from "./ingest/site"

const MAX_ATTEMPTS = 10
const RETRY_WINDOW_MS = 23 * 3_600_000

/** The same rules as /api/cron/contact. */
async function countWaiting(now: Date): Promise<number> {
  return prisma.contactTicket.count({
    where: {
      nextAttemptAt: { lte: now },
      deliveryAttempts: { lt: MAX_ATTEMPTS },
      createdAt: { gt: new Date(now.getTime() - RETRY_WINDOW_MS) },
      OR: [{ notifiedAt: null }, { autoRepliedAt: null }],
    },
  })
}

async function retryContactMessages(): Promise<[]> {
  const now = new Date()
  await prisma.contactRateLimit.deleteMany({ where: { expiresAt: { lt: now } } })
  const waiting = await countWaiting(now)
  console.log(`${waiting} contact message(s) waiting`)
  if (!waiting) return []
  const { APP_URL, CRON_SECRET } = process.env
  if (!APP_URL || !CRON_SECRET) throw new Error("APP_URL and CRON_SECRET are needed to send waiting contact messages")
  const response = await fetch(`${await siteOrigin(APP_URL)}/api/cron/contact`, { headers: { authorization: `Bearer ${CRON_SECRET}` }, redirect: "error", signal: AbortSignal.timeout(120_000) })
  if (!response.ok) throw new Error(`the site answered HTTP ${response.status} when asked to send waiting contact messages`)
  return []
}

export function contactRetryTask(): ShiftTask {
  return { name: "waiting contact messages", write: retryContactMessages }
}

if (isStartedDirectly(import.meta.url)) void runStandalone(contactRetryTask())
