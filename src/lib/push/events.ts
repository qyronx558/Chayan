import { EVENT_WORDS } from "@/lib/exams/stage"
import { todayIST } from "@/lib/ingest/normalize"
import { prisma } from "@/lib/prisma"
import { closingTitle, type PushEvent } from "@/lib/push/messages"

const DAY_MS = 86_400_000
/** Long enough to survive a week without shifts; deliveries stop anything from going out twice. */
const NEWS_DAYS = 7
const CLOSING_SOON_DAYS = 3

const isFollowed = { pushFollows: { some: {} } }

/** What happened lately to jobs and exams that somebody follows. */
export async function recentNews(now: Date): Promise<PushEvent[]> {
  const since = new Date(now.getTime() - NEWS_DAYS * DAY_MS)
  const news = await Promise.all([releasedDocuments(since), jobChanges(since), examReleases(since)])
  return news.flat()
}

async function releasedDocuments(since: Date): Promise<PushEvent[]> {
  const query = {
    where: { moderation: "APPROVED" as const, job: isFollowed, OR: [{ reviewedAt: { gte: since } }, { reviewedAt: null, createdAt: { gte: since } }] },
    select: { id: true, slug: true, title: true, jobId: true, createdAt: true, reviewedAt: true },
  }
  const [admitCards, answerKeys, results] = await Promise.all([prisma.admitCard.findMany(query), prisma.answerKey.findMany(query), prisma.result.findMany(query)])
  const toEvents = (rows: typeof results, kind: "admit-card" | "answer-key" | "result", title: string): PushEvent[] =>
    rows.map((row) => ({ key: `${kind}:${row.id}`, targetId: row.jobId!, occurredAt: row.reviewedAt ?? row.createdAt, title, body: row.title, path: `/${kind}/${row.slug}` }))
  return [
    ...toEvents(admitCards, "admit-card", EVENT_WORDS.ADMIT_CARD.done),
    ...toEvents(answerKeys, "answer-key", EVENT_WORDS.ANSWER_KEY.done),
    ...toEvents(results, "result", EVENT_WORDS.RESULT.done),
  ]
}

async function jobChanges(since: Date): Promise<PushEvent[]> {
  const updates = await prisma.jobUpdate.findMany({
    where: { createdAt: { gte: since }, job: { moderation: "APPROVED", ...isFollowed } },
    select: { id: true, jobId: true, summary: true, createdAt: true, job: { select: { title: true, slug: true } } },
  })
  return updates.map(({ id, jobId, summary, createdAt, job }) => ({ key: `update:${id}`, targetId: jobId, occurredAt: createdAt, title: "Details changed", body: `${job.title}: ${summary}`, path: `/apply/${job.slug}` }))
}

async function examReleases(since: Date): Promise<PushEvent[]> {
  const events = await prisma.examEvent.findMany({
    where: { published: true, releasedAt: { gte: since }, ...isFollowed },
    select: { id: true, kind: true, title: true, slug: true, cycleYear: true, releasedAt: true },
  })
  return events.map(({ id, kind, title, slug, cycleYear, releasedAt }) => ({
    key: `exam:${id}:${cycleYear}`,
    targetId: id,
    occurredAt: releasedAt,
    title: EVENT_WORDS[kind].done,
    body: `${title} ${cycleYear}`,
    path: `/exams/${slug}`,
  }))
}

/** One reminder per last date: a job whose date is extended is announced again. */
export async function closingSoon(now: Date): Promise<PushEvent[]> {
  const today = new Date(`${todayIST(now)}T00:00:00.000Z`)
  const jobs = await prisma.job.findMany({
    where: { moderation: "APPROVED", status: "ACTIVE", lastDate: { gte: today, lt: new Date(today.getTime() + (CLOSING_SOON_DAYS + 1) * DAY_MS) }, ...isFollowed },
    select: { id: true, title: true, slug: true, lastDate: true },
  })
  return jobs.map(({ id, title, slug, lastDate }) => ({
    key: `closing:${id}:${lastDate!.toISOString().slice(0, 10)}`,
    targetId: id,
    occurredAt: null,
    title: closingTitle(Math.floor((lastDate!.getTime() - today.getTime()) / DAY_MS)),
    body: title,
    path: `/apply/${slug}`,
  }))
}
