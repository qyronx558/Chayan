import { mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { settings, store } = vi.hoisted(() => ({
  settings: { readNewsSettings: vi.fn() },
  store: { countNewsToday: vi.fn(), loadCoveredPosts: vi.fn(), loadNewsTopics: vi.fn(), publishNews: vi.fn(), updateNews: vi.fn() },
}))
vi.mock("@/lib/news/settings", () => settings)
vi.mock("../../../../src/lib/news/settings", () => settings)
vi.mock("../../../../src/lib/news/store", () => ({ ...store, NEWS_DESK: "news-desk" }))

import type { AskAgent } from "../../../../scripts/agents/claude"
import { hasNewsForFollowers } from "../../../../scripts/agents/shift"
import { DatabaseWindow, runTasks } from "../../../../scripts/agents/task"
import { newsTask } from "../../../../scripts/news/desk"
import type { GetPage } from "../../../../scripts/news/feeds"
import { draft, outlet, source } from "./fixtures"

const outlets = ["a", "b", "c"].map((name) => outlet(name))
const event = { headlines: [1, 2, 3], topic: "india", importance: 4, coveredBy: null as number | null, hasNewFacts: false }
const HOURS_AGO = (hours: number) => new Date(Date.now() - hours * 3_600_000)
const ours = (updatedAt: Date | null) => ({ id: "post1", title: "Bridge", excerpt: "", content: "", sources: [], updatedAt })

const get = (async (url: string) => {
  if (url.endsWith("robots.txt")) return { status: 404, body: Buffer.from(""), url }
  const origin = new URL(url).origin
  const body = url.endsWith("/rss") ? `<rss><item><title>Bridge opens</title><link>${origin}/bridge</link></item></rss>` : `<article><p>${source(outlets[0]).text}</p></article>`
  return { status: 200, body: Buffer.from(body), url }
}) as unknown as GetPage

let folder: string
let answers: { events: object[]; draft: object; verdict: object }
const asked: string[] = []
const ask = (async ({ agent }: { agent: string }) => {
  asked.push(agent)
  if (agent === "news-editor") return { events: answers.events }
  return agent === "news-writer" ? answers.draft : answers.verdict
}) as unknown as AskAgent

async function runDesk(isDryRun = false, agents = ask) {
  const log: string[] = []
  const note = (message: string) => void log.push(message)
  const task = newsTask({ isDryRun, log: note, ask: agents, get, outlets, draftsFolder: folder })
  const outcome = await runTasks([task], { log: note, isDryRun, database: new DatabaseWindow(async () => {}) })
  return { ...outcome, log: log.join("\n") }
}

beforeEach(() => {
  vi.resetAllMocks()
  folder = mkdtempSync(path.join(tmpdir(), "news-"))
  asked.length = 0
  answers = { events: [event], draft: draft(), verdict: { passes: true, problems: [] } }
  settings.readNewsSettings.mockResolvedValue({ enabled: true, maxPerDay: 6 })
  store.countNewsToday.mockResolvedValue(0)
  store.loadCoveredPosts.mockResolvedValue([])
  store.loadNewsTopics.mockResolvedValue([{ slug: "india", name: "India" }])
  store.publishNews.mockResolvedValue("new-bridge")
  store.updateNews.mockResolvedValue("old-bridge")
})
afterEach(() => rmSync(folder, { recursive: true }))

describe("a story that may go live", () => {
  it("is published with its sources, and its page is refreshed", async () => {
    const { changes, failures } = await runDesk()
    expect(failures.size).toBe(0)
    expect(store.publishNews.mock.calls[0][1]).toMatchObject({ topicSlug: "india", sources: [{ name: "a" }, { name: "b" }, { name: "c" }] })
    expect(changes).toEqual([{ kind: "blog", slugs: ["new-bridge"] }])
  })

  it("alerts nobody", () => {
    expect(hasNewsForFollowers("news", [{ kind: "blog", slugs: ["new-bridge"] }])).toBe(false)
  })
})

describe("a story that must not go live", () => {
  const expectNothingPublished = async () => {
    const outcome = await runDesk()
    expect(store.publishNews).not.toHaveBeenCalled()
    expect(store.updateNews).not.toHaveBeenCalled()
    return outcome
  }

  it("still fails the fact check after two corrections", async () => {
    answers.verdict = { passes: false, problems: ["wrong year"] }
    expect((await expectNothingPublished()).log).toContain("wrong year")
    expect(asked.filter((agent) => agent === "news-checker")).toHaveLength(6)
  })

  it("passes only one of the two checks", async () => {
    const mixed = (async (order: { agent: string }) => {
      const answer = await ask(order as never)
      const isSecondCheck = order.agent === "news-checker" && asked.filter((agent) => agent === "news-checker").length % 2 === 0
      return isSecondCheck ? { passes: false, problems: ["one official, not two"] } : answer
    }) as unknown as AskAgent
    await runDesk(false, mixed)
    expect(store.publishNews).not.toHaveBeenCalled()
  })

  it("fails the fact check without a reason", async () => {
    answers.verdict = { passes: false, problems: [] }
    await expectNothingPublished()
  })

  it("breaks a rule, whatever the checker says", async () => {
    answers.draft = draft({ whatNext: ["It cost 7300 crore rupees."] })
    await expectNothingPublished()
    expect(asked).not.toContain("news-checker")
  })

  it("is reported by too few outlets, whatever the editor says", async () => {
    answers.events = [{ ...event, headlines: [1, 2], importance: 5 }]
    await expectNothingPublished()
  })

  it("names headlines that do not exist", async () => {
    answers.events = [{ ...event, headlines: [1, 98, 99] }]
    await expectNothingPublished()
  })

  it("comes after the day's limit", async () => {
    store.countNewsToday.mockResolvedValue(6)
    await expectNothingPublished()
  })

  it("is finished after somebody stopped news", async () => {
    settings.readNewsSettings.mockResolvedValueOnce({ enabled: true, maxPerDay: 6 }).mockResolvedValue({ enabled: false, maxPerDay: 6 })
    await expectNothingPublished()
  })
})

it("gives up after five events, because each try costs agent calls", async () => {
  answers.events = Array.from({ length: 9 }, () => event)
  answers.verdict = { passes: false, problems: ["wrong"] }
  await runDesk()
  expect(asked.filter((agent) => agent === "news-writer")).toHaveLength(15)
})

it("publishes at most two stories in one shift", async () => {
  answers.events = [event, event, event]
  await runDesk()
  expect(store.publishNews).toHaveBeenCalledTimes(2)
})

describe("an event we already have", () => {
  it.each([
    ["has nothing new", { coveredBy: 1, hasNewFacts: false }, HOURS_AGO(9)],
    ["was updated a moment ago", { coveredBy: 1, hasNewFacts: true }, HOURS_AGO(1)],
    ["is an article that the newsroom did not write, or was taken down", { coveredBy: 1, hasNewFacts: true }, null],
    ["is an article that does not exist", { coveredBy: 7, hasNewFacts: true }, HOURS_AGO(9)],
  ])("is left alone when it %s", async (_, over, updatedAt) => {
    store.loadCoveredPosts.mockResolvedValue([ours(updatedAt)])
    answers.events = [{ ...event, ...over }]
    await runDesk()
    expect(store.publishNews).not.toHaveBeenCalled()
    expect(store.updateNews).not.toHaveBeenCalled()
  })

  it("updates the same post with new facts, also after the day's limit", async () => {
    store.countNewsToday.mockResolvedValue(6)
    store.loadCoveredPosts.mockResolvedValue([ours(HOURS_AGO(9))])
    answers.events = [{ ...event, coveredBy: 1, hasNewFacts: true }]
    await runDesk()
    expect(store.updateNews.mock.calls[0][1]).toBe("post1")
    expect(store.publishNews).not.toHaveBeenCalled()
  })
})

describe("while news is off", () => {
  beforeEach(() => settings.readNewsSettings.mockResolvedValue({ enabled: false, maxPerDay: 6 }))

  it("asks nobody and publishes nothing", async () => {
    await runDesk()
    expect(asked).toEqual([])
    expect(store.publishNews).not.toHaveBeenCalled()
  })

  it("still writes drafts in a dry run", async () => {
    await runDesk(true)
    expect(readdirSync(folder)).toHaveLength(1)
    expect(store.publishNews).not.toHaveBeenCalled()
  })
})
