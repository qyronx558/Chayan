import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { SourceDef } from "@/lib/ingest/types"
import { followAlertsTask } from "../../../scripts/agents/follow-alerts"
import { hasNewsForFollowers, planShift } from "../../../scripts/agents/shift"
import { takeShiftLock, waitForShiftLock } from "../../../scripts/agents/shift-lock"
import { DatabaseWindow, runTasks, type ShiftTask } from "../../../scripts/agents/task"
import { RunMemory, type RunSettings } from "../../../scripts/ingest/memory"
import type { NoticeDesk } from "../../../scripts/ingest/newsroom"
import { noticesTask, takeTurns, type NoticeOrder } from "../../../scripts/ingest/notices"
import { Outbox } from "../../../scripts/ingest/outbox"
import type { IngestTransport } from "../../../scripts/ingest/transport"
import { extraction, NOTICE_TEXT } from "../lib/ingest/fixtures"

const log = () => {}
const NOTICE = "https://ssc.gov.in/new.pdf"
const board = { id: "ssc", name: "SSC", level: "CENTRAL", adapter: "html-links", url: "https://ssc.gov.in", schedule: "busy" } as SourceDef

let folder: string
beforeEach(() => { folder = mkdtempSync(path.join(tmpdir(), "shift-")) })
afterEach(() => {
  rmSync(folder, { recursive: true })
  process.exitCode = 0
})

function settings(enabled = true): RunSettings {
  const switches = { enabled, centralEnabled: true, stateEnabled: true, districtEnabled: true, maxLlmCalls: 50, maxNewPerSource: 15, geminiModel: null }
  return { config: { settings: switches, sources: [] } as unknown as RunSettings["config"], dueSources: [], taxonomy: { categories: ["Medical"], departments: [] } }
}

function fakeDatabase(isEnabled = true) {
  const stored = new Set<string>()
  const transport = {
    mode: "http",
    config: vi.fn(async () => settings(isEnabled).config),
    taxonomy: vi.fn(async () => settings().taxonomy),
    dueSources: vi.fn(async () => []),
    seen: vi.fn(async (urls: string[]) => urls.filter((url) => !stored.has(url))),
    ingest: vi.fn(async (posts: { sourceUrl: string }[]) => posts.map(({ sourceUrl }) => { stored.add(sourceUrl); return { sourceUrl, status: "POSTED" } })),
    finish: vi.fn(async () => {}),
    close: async () => {},
  }
  return { transport: transport as typeof transport & IngestTransport, stored }
}

const desk: NoticeDesk = { concurrency: 2, read: async () => ({ extraction: extraction(), confirmed: true, provider: "test" }) }

/** One quick check, with the files a real computer would keep between checks. */
async function quickCheck(transport: IngestTransport, over: { listed?: string[]; order?: Partial<NoticeOrder>; desk?: NoticeDesk } = {}) {
  const database = new DatabaseWindow(async () => {})
  const order: NoticeOrder = { label: "shift-quick", tier: "due", isDryRun: false, scheduled: true, trustsMemory: true, canWait: true, ...over.order }
  const task = noticesTask(order, {
    transport, database, log,
    memory: RunMemory.load(path.join(folder, "state.json")),
    outbox: Outbox.load(path.join(folder, "outbox.json")),
    sources: [board],
    listNotices: async () => (over.listed ?? [NOTICE]).map((url) => ({ sourceId: board.id, url, title: "Recruitment of Staff Nurse 2026", links: [] })),
    readDocument: async (url) => ({ text: NOTICE_TEXT, pdfBase64: null, isPdf: true, finalUrl: url, links: [] }),
    desk: over.desk ?? desk,
  })
  const outcome = await runTasks([task], { log, isDryRun: order.isDryRun, database })
  return { ...outcome, database }
}

function rememberSettings(enabled = true, handled: string[] = []) {
  const memory = RunMemory.load(path.join(folder, "state.json"))
  memory.refresh(settings(enabled), new Date())
  memory.remember(handled)
  memory.save()
}

const waitingPosts = () => Outbox.load(path.join(folder, "outbox.json")).posts.map((post) => post.sourceUrl)

describe("quick check", () => {
  it("never opens the database when nothing is new", async () => {
    rememberSettings(true, [NOTICE])
    const { transport } = fakeDatabase()
    const { database } = await quickCheck(transport)
    expect(database.openings).toBe(0)
    for (const call of [transport.config, transport.seen, transport.ingest, transport.finish]) expect(call).not.toHaveBeenCalled()
  })

  it("opens the database once for a new notice, and saves the waiting reports with it", async () => {
    rememberSettings()
    const { transport, stored } = fakeDatabase()
    await quickCheck(transport, { listed: [] })
    const { database } = await quickCheck(transport)
    expect(database.openings).toBe(1)
    expect([...stored]).toEqual([NOTICE])
    expect(transport.finish).toHaveBeenCalledTimes(2)
  })

  it("does not post the same notice again", async () => {
    rememberSettings()
    const { transport } = fakeDatabase()
    await quickCheck(transport)
    await quickCheck(transport)
    expect(transport.ingest).toHaveBeenCalledTimes(1)
  })
})

describe("when something goes wrong", () => {
  it("keeps finished posts on disk and saves them next time, without reading them again", async () => {
    rememberSettings()
    const { transport, stored } = fakeDatabase()
    transport.ingest.mockRejectedValueOnce(new Error("connection lost"))
    await quickCheck(transport)
    expect(waitingPosts()).toEqual([NOTICE])
    const read = vi.fn(desk.read)
    await quickCheck(transport, { desk: { ...desk, read } })
    expect(read).not.toHaveBeenCalled()
    expect([[...stored], waitingPosts()]).toEqual([[NOTICE], []])
  })

  it("does not post a notice that was saved just before a crash", async () => {
    rememberSettings()
    const { transport, stored } = fakeDatabase()
    transport.ingest.mockRejectedValueOnce(new Error("connection lost after saving"))
    await quickCheck(transport)
    stored.add(NOTICE)
    await quickCheck(transport)
    expect(transport.ingest).toHaveBeenCalledTimes(1)
    expect(waitingPosts()).toEqual([])
  })

  it("does not publish while the bot is paused in admin", async () => {
    rememberSettings()
    const { transport } = fakeDatabase(false)
    await quickCheck(transport)
    expect(transport.ingest).not.toHaveBeenCalled()
    expect(waitingPosts()).toEqual([NOTICE])
  })

  it("lets the other tasks finish when one fails", async () => {
    const saved: string[] = []
    const failing: ShiftTask = { name: "a", work: async () => { throw new Error("no internet") }, write: async () => { saved.push("a"); return [] } }
    const healthy: ShiftTask = { name: "b", write: async () => { saved.push("b"); return [{ kind: "job", slugs: ["x"] }] } }
    const { changes, failures } = await runTasks([failing, healthy], { log, isDryRun: false, database: new DatabaseWindow(async () => {}) })
    expect(saved).toEqual(["b"])
    expect(changes).toEqual([{ kind: "job", slugs: ["x"] }])
    expect(failures.get("a")).toBe("no internet")
  })
})

it("changes nothing in a dry run", async () => {
  const write = vi.fn(async () => [])
  await runTasks([{ name: "a", write }], { log, isDryRun: true, database: new DatabaseWindow(async () => {}) })
  expect(write).not.toHaveBeenCalled()
})

describe("shift lock", () => {
  it("lets one shift run at a time and forgets a crashed one", () => {
    const file = path.join(folder, "shift.lock")
    const giveBack = takeShiftLock(file)
    expect(giveBack).not.toBeNull()
    expect(takeShiftLock(file)).toBeNull()
    giveBack!()
    expect(existsSync(file)).toBe(false)

    writeFileSync(file, String(process.pid))
    const sevenHoursAgo = new Date(Date.now() - 7 * 3_600_000)
    utimesSync(file, sevenHoursAgo, sevenHoursAgo)
    expect(takeShiftLock(file)).not.toBeNull()
  })

  it("lets a daily shift wait for its turn, but not for ever", async () => {
    const file = path.join(folder, "shift.lock")
    const giveBack = takeShiftLock(file)!
    expect(await waitForShiftLock(0, { file })).toBeNull()
    setTimeout(giveBack, 30)
    expect(await waitForShiftLock(5_000, { file, retryMs: 5 })).not.toBeNull()
  })
})

describe("shift plan", () => {
  const notices: ShiftTask = { name: "notices" }
  const namesOf = (shift: "main" | "evening" | "quick", day: string) => planShift(shift, notices, new Date(day)).map((task) => task.name)
  it("closes expired jobs first and looks for new sources on Sundays only", () => {
    expect(namesOf("main", "2026-12-28T06:00:00Z")).toEqual(["close expired jobs", "notices", "waiting contact messages", "private job feeds", "care for live posts", "exam dates", "SEO scan", "SEO autopilot"])
    expect(namesOf("main", "2026-12-27T06:00:00Z")).toContain("new sources")
    expect(namesOf("quick", "2026-12-27T06:00:00Z")).toEqual(["notices"])
  })
  it("takes central, state and district notices in turn", () => {
    const of = (level: SourceDef["level"], id: number) => ({ src: { level }, id })
    const order = takeTurns([of("DISTRICT", 1), of("DISTRICT", 2), of("CENTRAL", 3), of("STATE", 4), of("CENTRAL", 5)])
    expect(order.map(({ id }) => id)).toEqual([3, 4, 1, 5, 2])
  })
})

describe("alerts for followers", () => {
  it("run after the main and evening shift, and after a quick check only when it changed pages", () => {
    expect(hasNewsForFollowers("main", [])).toBe(true)
    expect(hasNewsForFollowers("evening", [])).toBe(true)
    expect(hasNewsForFollowers("quick", [])).toBe(false)
    expect(hasNewsForFollowers("quick", [{ kind: "result", slugs: ["ssc-cgl"] }])).toBe(true)
  })

  it("never open the database when the push keys are missing", async () => {
    const database = new DatabaseWindow(async () => {})
    await runTasks([followAlertsTask({ isDaily: true, send: null })], { log, isDryRun: false, database })
    expect(database.openings).toBe(0)
  })
})
