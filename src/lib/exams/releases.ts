import type { ExamEventKind } from "@prisma/client"
import { matchJob } from "@/lib/ingest/match"
import type { IngestKind } from "@/lib/ingest/types"
import { prisma } from "@/lib/prisma"

const EVENT_KIND: Partial<Record<IngestKind, ExamEventKind>> = { results: "RESULT", "admit-cards": "ADMIT_CARD", "answer-keys": "ANSWER_KEY" }
const DAY_MS = 86_400_000
/** How long a finished event stays on "Out now" before next year's estimate begins. */
const SHOW_RELEASED_DAYS = 60

/** Switches the matching exam page to "Out now" when its official notice is published. */
export async function markReleased(notice: { kind: IngestKind; title: string; url: string }, now: Date): Promise<string | null> {
  const kind = EVENT_KIND[notice.kind]
  if (!kind) return null
  const waiting = await prisma.examEvent.findMany({ where: { kind, published: true, releasedAt: null }, select: { id: true, title: true, slug: true, cycleYear: true } })
  const sameYear = waiting.filter((event) => notice.title.includes(String(event.cycleYear)))
  const id = matchJob({ title: notice.title, advertisementNo: null }, sameYear.map((event) => ({ ...event, advertisementNo: null })))
  if (!id) return null
  await prisma.examEvent.update({ where: { id }, data: { releasedAt: now, releaseUrl: notice.url, factsChangedAt: now } })
  return sameYear.find((event) => event.id === id)?.slug ?? null
}

/** Moves finished events into the history and starts the next cycle. */
export async function startNextCycles(now: Date): Promise<string[]> {
  const finished = await prisma.examEvent.findMany({ where: { releasedAt: { lt: new Date(now.getTime() - SHOW_RELEASED_DAYS * DAY_MS) } } })
  for (const { id, cycleYear, releasedAt, releaseUrl } of finished) {
    if (!releasedAt) continue
    const release = { releasedOn: releasedAt, sources: releaseUrl ? [releaseUrl] : [] }
    await prisma.$transaction([
      prisma.examRelease.upsert({ where: { eventId_year: { eventId: id, year: cycleYear } }, create: { eventId: id, year: cycleYear, ...release }, update: release }),
      prisma.examEvent.update({
        where: { id },
        data: { cycleYear: cycleYear + 1, releasedAt: null, releaseUrl: null, officialDate: null, officialNoticeUrl: null, factsChangedAt: now },
      }),
    ])
  }
  return finished.map((event) => event.slug)
}
