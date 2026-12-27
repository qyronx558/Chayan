/**
 * Tells followers' phones about new admit cards, answer keys, results and dates (docs/push-alerts.md).
 *
 *   npx tsx scripts/agents/follow-alerts.ts     everything, including "closing soon"
 */
import "../ingest/env" // must stay first
import { deleteOldFollows, deliverEvents } from "../../src/lib/push/deliver"
import { closingSoon, recentNews } from "../../src/lib/push/events"
import { createPushSender, type SendPush } from "../../src/lib/push/sender"
import { isStartedDirectly, runStandalone } from "./standalone"
import type { ShiftTask } from "./task"

interface AlertOptions {
  /** Once a day: reminders of last dates, and cleaning up old follows. */
  isDaily: boolean
  send?: SendPush | null
}

export function followAlertsTask({ isDaily, send = createPushSender() }: AlertOptions): ShiftTask {
  const write = async (): Promise<[]> => {
    const now = new Date()
    const events = [...(await recentNews(now)), ...(isDaily ? await closingSoon(now) : [])]
    const counts = await deliverEvents(events, send!)
    if (isDaily) await deleteOldFollows(now)
    console.log(JSON.stringify({ followAlerts: { events: events.length, ...counts } }))
    if (counts.failed && !counts.sent) throw new Error(`none of ${counts.failed} notification(s) could be sent; they are tried again next time`)
    return []
  }
  return { name: "alerts for followers", write, hasResults: () => send !== null }
}

if (isStartedDirectly(import.meta.url)) void runStandalone(followAlertsTask({ isDaily: true }))
