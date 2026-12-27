import { prisma } from "@/lib/prisma"
import { isNewsFor, messagesFor, type PushEvent } from "@/lib/push/messages"
import type { PushAddress, SendOutcome, SendPush } from "@/lib/push/sender"

const DEVICES_AT_ONCE = 50
const DAY_MS = 86_400_000
const DELIVERY_MEMORY_DAYS = 60
const FOLLOW_LIFETIME_DAYS = 548

interface Recipient extends PushAddress {
  id: string
  events: PushEvent[]
}

export type DeliveryCounts = Record<SendOutcome, number>

/** Sends every event to its followers, at most once per device. */
export async function deliverEvents(events: PushEvent[], send: SendPush): Promise<DeliveryCounts> {
  const counts: DeliveryCounts = { sent: 0, gone: 0, failed: 0 }
  if (!events.length) return counts
  let afterId: string | undefined
  for (;;) {
    const devices = await followersOf(events, afterId)
    const outcomes = await Promise.all((await claim(devices)).map((recipient) => sendTo(recipient, send)))
    for (const outcome of outcomes.flat()) counts[outcome]++
    if (devices.length < DEVICES_AT_ONCE) return counts
    afterId = devices.at(-1)!.id
  }
}

async function followersOf(events: PushEvent[], afterId: string | undefined): Promise<Recipient[]> {
  const targetIds = [...new Set(events.map((event) => event.targetId))]
  const followsTarget = { OR: [{ jobId: { in: targetIds } }, { examEventId: { in: targetIds } }] }
  const devices = await prisma.pushDevice.findMany({
    where: { id: { gt: afterId }, follows: { some: followsTarget } },
    orderBy: { id: "asc" },
    take: DEVICES_AT_ONCE,
    select: { id: true, endpoint: true, p256dh: true, auth: true, follows: { where: followsTarget } },
  })
  return devices.map(({ follows, ...device }) => ({
    ...device,
    events: events.filter((event) => follows.some((follow) => (follow.jobId ?? follow.examEventId) === event.targetId && isNewsFor(follow, event))),
  }))
}

/** Two runs at the same time each get different rows back, so only one of them sends. */
async function claim(recipients: Recipient[]): Promise<Recipient[]> {
  const claimed = await prisma.pushDelivery.createManyAndReturn({
    data: recipients.flatMap(({ id, events }) => events.map((event) => ({ deviceId: id, eventKey: event.key }))),
    skipDuplicates: true,
    select: { deviceId: true, eventKey: true },
  })
  const isClaimed = new Set(claimed.map(({ deviceId, eventKey }) => `${deviceId} ${eventKey}`))
  return recipients
    .map((recipient) => ({ ...recipient, events: recipient.events.filter((event) => isClaimed.has(`${recipient.id} ${event.key}`)) }))
    .filter((recipient) => recipient.events.length > 0)
}

async function sendTo({ id, events, ...address }: Recipient, send: SendPush): Promise<SendOutcome[]> {
  const messages = messagesFor(events)
  const outcomes = await Promise.all(messages.map((message) => send(address, message)))
  if (outcomes.includes("gone")) {
    await prisma.pushDevice.deleteMany({ where: { id } })
    return ["gone"]
  }
  const isSummary = messages.length < events.length
  const failedKeys = events.filter((_, index) => outcomes[isSummary ? 0 : index] === "failed").map((event) => event.key)
  if (failedKeys.length) await prisma.pushDelivery.deleteMany({ where: { deviceId: id, eventKey: { in: failedKeys } } })
  return outcomes
}

/** Old follows would keep expired jobs in the database for ever. */
export async function deleteOldFollows(now: Date): Promise<void> {
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS)
  await prisma.pushFollow.deleteMany({ where: { createdAt: { lt: daysAgo(FOLLOW_LIFETIME_DAYS) } } })
  await prisma.pushDevice.deleteMany({ where: { follows: { none: {} } } })
  await prisma.pushDelivery.deleteMany({ where: { sentAt: { lt: daysAgo(DELIVERY_MEMORY_DAYS) } } })
}
