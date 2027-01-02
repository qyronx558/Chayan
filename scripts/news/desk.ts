import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import type { AgentRun } from "../../src/lib/agents/operator"
import { LlmUnavailableError } from "../../src/lib/ingest/extract"
import { readNewsSettings, type NewsSettings } from "../../src/lib/news/settings"
import { countNewsToday, loadCoveredPosts, loadNewsTopics, NEWS_DESK, publishNews, updateNews, type CoveredPost, type NewsPost } from "../../src/lib/news/store"
import { slugify } from "../../src/lib/utils"
import { askAgent, type AskAgent } from "../agents/claude"
import type { Log, ShiftTask } from "../agents/task"
import { politeGet } from "../ingest/http"
import { toHtml } from "./draft"
import { chooseEvents, type NewsEvent } from "./editor"
import { readHeadlines, readSources, type GetPage } from "./feeds"
import { OUTLETS, type Outlet } from "./outlets"
import { hasEnoughToRead, toNewsSources } from "./rules"
import { writeStory } from "./write-story"

const MAX_STORIES_PER_SHIFT = 2
/** Each try costs several agent calls. */
const MAX_TRIES_PER_SHIFT = 5
const DRAFTS_FOLDER = path.resolve(".ingest-memory/news")

export interface NewsDeskOptions {
  /** Writes the stories to files and publishes nothing, also while news is switched off. */
  isDryRun: boolean
  log: Log
  ask?: AskAgent
  get?: GetPage
  outlets?: Outlet[]
  draftsFolder?: string
}

interface FinishedStory {
  post: NewsPost
  earlier: CoveredPost | null
}

function saveDraft({ post, earlier }: FinishedStory, folder: string): string {
  mkdirSync(folder, { recursive: true })
  const file = path.join(folder, `${new Date().toISOString().slice(0, 16).replace(":", "")}-${slugify(post.title).slice(0, 60)}.html`)
  const sources = post.sources.map(({ name, url }) => `<li>${name}: ${url}</li>`).join("")
  writeFileSync(file, `<h1>${post.title}</h1><p>${earlier ? `Updates: ${earlier.title}` : "New story"}</p><p>${post.excerpt}</p>${post.content}<h2>Sources</h2><ul>${sources}</ul>`)
  return file
}

/** Finds big events, writes and checks stories about them, and publishes those that pass. */
export function newsTask({ isDryRun, log, ask = askAgent, get = politeGet, outlets = OUTLETS, draftsFolder = DRAFTS_FOLDER }: NewsDeskOptions): ShiftTask {
  const now = new Date()
  const run: AgentRun = { runId: `news:${now.toISOString()}`, agent: NEWS_DESK }
  const finished: FinishedStory[] = []
  let settings: NewsSettings = { enabled: false, maxPerDay: 0 }
  let publishedToday = 0
  let covered: CoveredPost[] = []
  let topics: { slug: string; name: string }[] = []

  const read = async () => {
    settings = await readNewsSettings()
    if (!settings.enabled && !isDryRun) return
    publishedToday = await countNewsToday(now)
    covered = await loadCoveredPosts(now)
    topics = await loadNewsTopics()
  }

  const writeAbout = async (event: NewsEvent): Promise<boolean> => {
    const label = event.headlines[0].title
    const sources = await readSources(event.headlines, get)
    if (!hasEnoughToRead(sources)) {
      log(`skip "${label}": too little to read`)
      return false
    }
    const { draft, problems } = await writeStory(event, sources, { ask, now })
    if (!draft) {
      log(`skip "${label}": ${problems.join("; ")}`)
      return false
    }
    const { title, excerpt, tags } = draft
    finished.push({ earlier: event.earlier, post: { title, excerpt, tags, content: toHtml(draft), topicSlug: event.topicSlug, sources: toNewsSources(sources) } })
    log(`${event.earlier ? "update" : "new story"}: ${title}`)
    return true
  }

  const writeStories = async (events: NewsEvent[]) => {
    let roomForNew = settings.maxPerDay - publishedToday
    let triesLeft = MAX_TRIES_PER_SHIFT
    for (const event of events) {
      if (finished.length >= MAX_STORIES_PER_SHIFT || triesLeft === 0) return
      if (!event.earlier && roomForNew <= 0) continue
      triesLeft--
      const isWritten = await writeAbout(event)
      if (isWritten && !event.earlier) roomForNew--
    }
  }

  const work = async () => {
    if (!settings.enabled && !isDryRun) return log("News is switched off in Admin")
    const headlines = await readHeadlines(outlets, now, get)
    const events = headlines.length ? await chooseEvents({ headlines, covered, topics, now, ask }) : []
    log(`${headlines.length} headlines, ${events.length} big event(s) to write about`)
    try {
      await writeStories(events)
    } catch (error) {
      if (!(error instanceof LlmUnavailableError) || finished.length === 0) throw error
      log(`${error.message} - the finished stories are kept`)
    }
    if (isDryRun) for (const story of finished) log(`draft: ${saveDraft(story, draftsFolder)}`)
  }

  const write = async () => {
    const latest = await readNewsSettings()
    if (!latest.enabled) {
      log("News was switched off while the stories were written, so nothing is published")
      return []
    }
    const slugs: string[] = []
    for (const { post, earlier } of finished) slugs.push(earlier ? await updateNews(run, earlier.id, post, now) : await publishNews(run, post, now))
    log(`${slugs.length} story page(s) live. Undo all of them with: npm run newsroom:undo -- --run=${run.runId}`)
    return [{ kind: "blog" as const, slugs }]
  }

  return { name: "news", read, work, write, hasResults: () => finished.length > 0 }
}
