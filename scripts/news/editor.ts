import { z } from "zod"
import type { CoveredPost } from "../../src/lib/news/store"
import type { AskAgent } from "../agents/claude"
import type { Headline } from "./feeds"
import { isBigEvent } from "./rules"

const MAX_SOURCES = 6
const MIN_IMPORTANCE = 3
/** A story is not rewritten again and again while reports come in. */
const MIN_HOURS_BETWEEN_UPDATES = 3

const eventsSchema = z.object({
  events: z.array(
    z.object({
      headlines: z.array(z.number().int()).min(1),
      topic: z.string(),
      importance: z.number().int().min(1).max(5),
      coveredBy: z.number().int().nullable(),
      hasNewFacts: z.boolean(),
    })
  ).max(15),
})

type ChosenEvent = z.infer<typeof eventsSchema>["events"][number]

export interface NewsEvent {
  headlines: Headline[]
  topicSlug: string
  /** The story to update. Null for a new one. */
  earlier: CoveredPost | null
}

export interface EditorDesk {
  headlines: Headline[]
  covered: CoveredPost[]
  topics: { slug: string; name: string }[]
  now: Date
  ask: AskAgent
}

const usefulness = ({ outlet }: Headline) => (outlet.isOfficial ? 2 : outlet.hasOnlySummaries ? 0 : 1)

/** One report for each outlet, those with the most to read first. */
function bestReports(headlines: Headline[]): Headline[] {
  const perOutlet = new Map(headlines.map((headline) => [headline.outlet.name, headline]))
  return [...perOutlet.values()].sort((a, b) => usefulness(b) - usefulness(a)).slice(0, MAX_SOURCES)
}

function mayUpdate({ updatedAt }: CoveredPost, now: Date): boolean {
  return updatedAt !== null && now.getTime() - updatedAt.getTime() >= MIN_HOURS_BETWEEN_UPDATES * 3_600_000
}

function toNewsEvent(event: ChosenEvent, { headlines, covered, now }: EditorDesk): NewsEvent[] {
  const reports = bestReports(event.headlines.flatMap((number) => headlines[number - 1] ?? []))
  const isCovered = event.coveredBy !== null
  const earlier = isCovered ? (covered[event.coveredBy! - 1] ?? null) : null
  if (!isBigEvent(reports) || event.importance < MIN_IMPORTANCE) return []
  if (isCovered && !(earlier && event.hasNewFacts && mayUpdate(earlier, now))) return []
  return [{ headlines: reports, topicSlug: event.topic, earlier }]
}

/** The events worth a story, most important first. The agent groups and ranks; the rules decide what counts as big. */
export async function chooseEvents(desk: EditorDesk): Promise<NewsEvent[]> {
  const list = desk.headlines.map(({ outlet, title, summary }, index) => `${index + 1}. [${outlet.name}] ${title} | ${summary}`).join("\n")
  const covered = desk.covered.map(({ title }, index) => `${index + 1}. ${title}`).join("\n") || "none"
  const topics = desk.topics.map(({ slug, name }) => `${slug} (${name})`).join(", ")
  const prompt = `NOW: ${desk.now.toISOString()}\n\nTOPICS: ${topics}\n\nOUR ARTICLES OF THE LAST DAYS:\n${covered}\n\nHEADLINES:\n${list}`
  const { events } = await desk.ask({ agent: "news-editor", prompt, schema: eventsSchema })
  return events.sort((a, b) => b.importance - a.importance).flatMap((event) => toNewsEvent(event, desk))
}
