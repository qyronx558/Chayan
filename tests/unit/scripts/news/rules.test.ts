import { describe, expect, it } from "vitest"
import { draftSchema, toHtml } from "../../../../scripts/news/draft"
import { OUTLETS } from "../../../../scripts/news/outlets"
import { hasEnoughToRead, isBigEvent, problemsOf } from "../../../../scripts/news/rules"
import { draft, headline, NOW, outlet, source } from "./fixtures"

const official = outlet("ministry", { isOfficial: true })

describe("isBigEvent", () => {
  it.each([
    ["one publisher", [outlet("a")], false],
    ["two publishers", [outlet("a"), outlet("b")], false],
    ["three publishers", [outlet("a"), outlet("b"), outlet("c")], true],
    ["three outlets of two owners", [outlet("a"), outlet("b", { owner: "a" }), outlet("c")], false],
    ["an official body alone", [official], false],
    ["an official body and a publisher", [official, outlet("a")], true],
  ])("%s", (_, outlets, isBig) => {
    expect(isBigEvent(outlets.map((from) => headline(from)))).toBe(isBig)
  })
})

describe("hasEnoughToRead", () => {
  it("needs one official text or two full reports", () => {
    const short = "Only a summary"
    expect(hasEnoughToRead([source(official)])).toBe(true)
    expect(hasEnoughToRead([source(outlet("a")), source(outlet("b"))])).toBe(true)
    expect(hasEnoughToRead([source(outlet("a")), source(outlet("b"), short)])).toBe(false)
  })
})

describe("problemsOf", () => {
  const sources = [source(outlet("a")), source(outlet("b"))]

  it("accepts a good draft, also with another way to write a number", () => {
    expect(problemsOf(draft(), sources, NOW)).toEqual([])
  })

  it("finds a number that no source has", () => {
    expect(problemsOf(draft({ whatNext: ["The bridge cost 7300 crore rupees."] }), sources, NOW).join()).toContain("7300")
  })

  it("finds copied wording", () => {
    expect(problemsOf(draft({ background: [sources[0].text] }), sources, NOW).join()).toContain("own words")
  })

  it("finds a text that is too short", () => {
    expect(problemsOf(draft({ whyItMatters: ["It helps."] }), sources, NOW).join()).toContain("at least")
  })
})

it("never lets markup from a web site into the page", () => {
  const html = toHtml(draft({ whatNext: ['<img src=x onerror="alert(1)">'] }))
  expect(html).not.toContain("<img")
  expect(html).not.toContain("The background")
})

it("refuses a tag that would split into two", () => {
  expect(draftSchema.safeParse(draft({ tags: ["Patna, Bihar"] })).success).toBe(false)
})

it("lists each outlet once, with feeds over HTTPS", () => {
  expect(new Set(OUTLETS.map(({ name }) => name)).size).toBe(OUTLETS.length)
  expect(OUTLETS.flatMap(({ feeds }) => feeds).every((feed) => feed.startsWith("https://"))).toBe(true)
})
