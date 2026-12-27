import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { BotRuntimeConfig } from "@/lib/ingest/control"
import { repairApplyLink } from "@/lib/agents/repairs"
import { parseAgent, readReply } from "../../../scripts/agents/claude"
import { proveDate, withMonthFirstDates } from "../../../scripts/agents/research-dates"
import { checkLinks, correctLink } from "../../../scripts/ingest/link-check"
import { RunMemory } from "../../../scripts/ingest/memory"
import { revalidationsFor } from "../../../scripts/ingest/site"

const FORM = "https://ibpsreg.ibps.in/pocrp26/"
const page = (over: object = {}) => ({ status: 200, url: FORM, contentType: "text/html", ...over })
const apply = { role: "apply" as const, label: "Apply online", url: FORM }

describe("link check", () => {
  it("keeps a working application page", () => expect(correctLink(apply, page())).toEqual(apply))
  it("removes a page that is gone", () => expect(correctLink(apply, page({ status: 404 }))).toBeNull())
  it("never leaves a PDF behind an Apply button", () => {
    expect(correctLink(apply, page({ contentType: "application/pdf" }))?.role).toBe("application-form")
  })
  it("calls a link that lands on the home page a website", () => {
    expect(correctLink(apply, page({ url: "https://www.ibps.in/" }))?.role).toBe("website")
  })
  it("keeps a printed address when the site does not answer", async () => {
    expect(await checkLinks([apply], () => Promise.reject(new Error("timeout")))).toEqual([apply])
  })
})

describe("repairApplyLink", () => {
  const job = { applyLink: FORM, officialWebsite: null, officialNotification: null, officialLinks: null }
  it("leaves a real application page alone", () => expect(repairApplyLink(job)).toBeNull())
  it("moves a PDF to the important links", () => {
    const pdf = "https://x.gov.in/notice.pdf"
    expect(repairApplyLink({ ...job, applyLink: pdf, officialNotification: pdf })?.changes).toEqual({ applyLink: null, officialLinks: [{ role: "notification", label: "", url: pdf }] })
  })
  it("turns a home page into the official website", () => {
    expect(repairApplyLink({ ...job, applyLink: "https://ssc.gov.in/" })?.changes).toEqual({ applyLink: null, officialWebsite: "https://ssc.gov.in/" })
  })
})

describe("past date evidence", () => {
  const prints = (dates: Record<string, string[]>) => async (url: string) => dates[url] ?? []
  const OFFICIAL = "https://www.cbse.gov.in/a.pdf"
  const [first, second] = ["https://news-one.com/a", "https://news-two.com/b"]

  it("accepts one official page", async () => {
    expect(await proveDate("2025-05-13", [OFFICIAL], "cbse.gov.in", prints({ [OFFICIAL]: ["2025-05-13"] }))).toEqual([OFFICIAL])
  })
  it("needs two different news sites", async () => {
    const both = prints({ [first]: ["2025-05-13"], [second]: ["2025-05-13"], "https://news-one.com/c": ["2025-05-13"] })
    expect(await proveDate("2025-05-13", [first, "https://news-one.com/c"], "cbse.gov.in", both)).toEqual([])
    expect(await proveDate("2025-05-13", [first, second], "cbse.gov.in", both)).toEqual([first, second])
  })
  it("rejects a date the page does not print", async () => {
    expect(await proveDate("2025-05-13", [OFFICIAL], "cbse.gov.in", prints({ [OFFICIAL]: ["2025-05-14"] }))).toEqual([])
  })
  it("turns month-first dates around", () => {
    expect(withMonthFirstDates("Declared on March 29, 2025.")).toContain("29 March 2025")
  })
})

describe("agent replies", () => {
  it("reads the settings of an agent file", () => {
    expect(parseAgent('---\nname: x\nmodel: haiku\ntools: ""\n---\n\nDo it.\n')).toEqual({ model: "haiku", tools: "", prompt: "Do it." })
  })
  it("takes the structured answer and fails on an error", () => {
    expect(readReply('noise\n{"type":"result","structured_output":{"a":1}}')).toEqual({ a: 1 })
    expect(() => readReply('{"type":"result","is_error":true,"result":"usage limit reached"}')).toThrow(/usage limit/)
    expect(() => readReply("")).toThrow(/no result/)
  })
})

describe("RunMemory", () => {
  const settings = { config: { settings: {}, sources: [] } as unknown as BotRuntimeConfig, dueSources: ["ssc"], taxonomy: { categories: [], departments: [] } }
  const savedAt = new Date("2026-12-27T06:00:00Z")
  let folder: string
  beforeEach(() => { folder = mkdtempSync(path.join(tmpdir(), "memory-")) })
  afterEach(() => rmSync(folder, { recursive: true }))

  it("answers from the last run for a little over a day and remembers handled notices", () => {
    const file = path.join(folder, "state.json")
    const memory = RunMemory.load(file)
    memory.remember(["https://x.gov.in/1.pdf"])
    memory.refresh(settings, savedAt)
    memory.save()
    const next = RunMemory.load(file)
    expect(next.recent(new Date("2026-12-28T07:00:00Z"))?.dueSources).toEqual(["ssc"])
    expect(next.recent(new Date("2026-12-28T09:00:00Z"))).toBeNull()
    expect([next.isHandled("https://x.gov.in/1.pdf"), next.isHandled("https://x.gov.in/2.pdf")]).toEqual([true, false])
  })

  it("leaves a notice alone after three failures, also across runs", () => {
    const file = path.join(folder, "state.json")
    const url = "https://x.gov.in/broken.pdf"
    const first = RunMemory.load(file)
    first.refresh(settings, savedAt)
    first.rememberFailure(url)
    first.rememberFailure(url)
    first.save()
    const next = RunMemory.load(file)
    expect(next.isHandled(url)).toBe(false)
    next.rememberFailure(url)
    expect(next.isHandled(url)).toBe(true)
  })
})

it("groups changed posts by page kind once", () => {
  const changes = [{ entity: "Job" as const, slug: "a" }, { entity: "Job" as const, slug: "a" }, { entity: "AdmitCard" as const, slug: "b" }]
  expect(revalidationsFor(changes)).toEqual([{ kind: "job", slugs: ["a"] }, { kind: "admit-card", slugs: ["b"] }])
})
