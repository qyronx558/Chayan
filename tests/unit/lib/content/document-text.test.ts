import { describe, expect, it } from "vitest"
import { excerpt, isThinDocument, MIN_DOCUMENT_TEXT_CHARS, plainText, stripTemplateText } from "@/lib/content/document-text"

const UNIQUE = "<p><strong>IB MTS Final Result 2026</strong> has been published by Intelligence Bureau. Final result covering 362 posts.</p>"
const TEMPLATE =
  "<p>Candidates should verify their details only through the official authority link, keep a copy of the result-related document, and carefully read any next-stage instructions such as counselling, document verification, skill/physical test, interview or joining requirements. This ChayanJobs summary is written as an original, user-focused update rather than copied source text.</p>"
const imported = `<div style="line-height:1.7">${UNIQUE}${TEMPLATE}</div>`

describe("stripTemplateText", () => {
  it("removes the repeated imported paragraph and keeps the unique one", () => {
    const out = stripTemplateText(imported)

    expect(out).toContain("362 posts")
    expect(out).not.toMatch(/written as an original/i)
    expect(out).not.toMatch(/Candidates should verify/)
    expect(out).not.toContain("<p></p>")
  })

  it("returns null for empty input or text that was only template", () => {
    expect(stripTemplateText(null)).toBeNull()
    expect(stripTemplateText("")).toBeNull()
    expect(stripTemplateText(TEMPLATE)).toBeNull()
  })

  it("leaves text without template sentences unchanged", () => {
    expect(stripTemplateText(UNIQUE)).toBe(UNIQUE)
  })
})

describe("plainText and excerpt", () => {
  it("drops tags and entities and collapses whitespace", () => {
    expect(plainText("<p>A&nbsp;&amp;  <b>B</b></p>")).toBe("A & B")
  })

  it("keeps short text whole and cuts long text at a word", () => {
    expect(excerpt("<p>short</p>")).toBe("short")
    const cut = excerpt(`<p>${"word ".repeat(60)}</p>`, 50)
    expect(cut.length).toBeLessThanOrEqual(50)
    expect(cut.endsWith("word...")).toBe(true)
  })
})

describe("isThinDocument", () => {
  it("counts only the text left after the template is removed", () => {
    expect(isThinDocument(imported)).toBe(true)
  })

  it("is thin when empty and substantial at the limit", () => {
    expect(isThinDocument(null)).toBe(true)
    expect(isThinDocument(`<p>${"a".repeat(MIN_DOCUMENT_TEXT_CHARS - 1)}</p>`)).toBe(true)
    expect(isThinDocument(`<p>${"a".repeat(MIN_DOCUMENT_TEXT_CHARS)}</p>`)).toBe(false)
  })
})
