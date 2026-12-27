import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { isPushServiceEndpoint } from "@/lib/push/endpoint"
import { MAX_FOLLOWS } from "@/lib/push/limits"

const base64UrlOf = (bytes: number) =>
  z.string().max(200).regex(/^[A-Za-z0-9_-]+$/).refine((value) => Buffer.from(value, "base64url").length === bytes, "has the wrong length")

const ids = z.array(z.string().min(1).max(40)).max(MAX_FOLLOWS)

export const deviceFollowsSchema = z
  .object({
    subscription: z.object({
      endpoint: z.string().max(1000).refine(isPushServiceEndpoint, "is not a push service"),
      keys: z.object({ p256dh: base64UrlOf(65), auth: base64UrlOf(16) }),
    }),
    jobIds: ids,
    examEventIds: ids,
  })
  .refine(({ jobIds, examEventIds }) => jobIds.length + examEventIds.length <= MAX_FOLLOWS, `can hold at most ${MAX_FOLLOWS} follows`)

export type DeviceFollows = z.infer<typeof deviceFollowsSchema>
export type FollowedIds = Pick<DeviceFollows, "jobIds" | "examEventIds">

/** Makes the stored follows of a device equal to the given list, and returns the ones that exist. */
export async function saveDeviceFollows({ subscription, jobIds, examEventIds }: DeviceFollows): Promise<FollowedIds> {
  const { endpoint, keys } = subscription
  const known = await existingIds({ jobIds, examEventIds })
  if (!known.jobIds.length && !known.examEventIds.length) {
    await prisma.pushDevice.deleteMany({ where: { endpoint } })
    return known
  }
  await prisma.$transaction(async (tx) => {
    const { id: deviceId } = await tx.pushDevice.upsert({ where: { endpoint }, create: { endpoint, ...keys }, update: keys, select: { id: true } })
    await tx.pushFollow.deleteMany({
      where: { deviceId, OR: [{ jobId: { not: null, notIn: known.jobIds } }, { examEventId: { not: null, notIn: known.examEventIds } }] },
    })
    await tx.pushFollow.createMany({
      data: [...known.jobIds.map((jobId) => ({ deviceId, jobId })), ...known.examEventIds.map((examEventId) => ({ deviceId, examEventId }))],
      skipDuplicates: true,
    })
  })
  return known
}

async function existingIds({ jobIds, examEventIds }: FollowedIds): Promise<FollowedIds> {
  const [jobs, examEvents] = await Promise.all([
    prisma.job.findMany({ where: { id: { in: jobIds }, moderation: "APPROVED" }, select: { id: true } }),
    prisma.examEvent.findMany({ where: { id: { in: examEventIds }, published: true }, select: { id: true } }),
  ])
  return { jobIds: jobs.map(({ id }) => id), examEventIds: examEvents.map(({ id }) => id) }
}
