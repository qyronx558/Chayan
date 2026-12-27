/** Something a follower wants to know. `occurredAt` is null for reminders, which also concern new followers. */
export interface PushEvent {
  key: string
  targetId: string
  occurredAt: Date | null
  title: string
  body: string
  path: string
}

export interface PushMessage {
  title: string
  body: string
  path: string
  /** A newer notification with the same tag replaces the older one on the phone. */
  tag: string
}

const MAX_SEPARATE_MESSAGES = 3
const CAMPAIGN = "utm_source=push&utm_medium=notification"

export function isNewsFor(follow: { createdAt: Date }, event: PushEvent): boolean {
  return event.occurredAt === null || event.occurredAt > follow.createdAt
}

/** One message per event, or a single summary when there are too many. */
export function messagesFor(events: PushEvent[]): PushMessage[] {
  if (events.length > MAX_SEPARATE_MESSAGES) {
    return [{ title: `${events.length} updates for you`, body: events.map((event) => event.title).join(" · "), path: tracked("/following"), tag: "summary" }]
  }
  return events.map(({ key, title, body, path }) => ({ title, body, path: tracked(path), tag: key }))
}

export function closingTitle(daysLeft: number): string {
  if (daysLeft === 0) return "Last day to apply"
  return daysLeft === 1 ? "Closes tomorrow" : `Closes in ${daysLeft} days`
}

function tracked(path: string): string {
  return `${path}?${CAMPAIGN}`
}
