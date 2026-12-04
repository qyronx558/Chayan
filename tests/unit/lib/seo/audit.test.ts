import { describe, expect, it } from "vitest"
import { auditDoc, markDuplicateTitles, siteHealth, stripHtml, wordCount } from "@/lib/seo/audit"
import type { SeoDoc } from "@/lib/seo/types"

const NOW = new Date("2026-12-05T00:00:00Z")

function doc(over: Partial<SeoDoc> = {}): SeoDoc {
  return {
    type: "JOB",
    id: "j1",
    slug: "ssc-cgl-2026",
    path: "/apply/ssc-cgl-2026",
    title: "SSC CGL 2026 Notification",
    live: true,
    body: Array.from({ length: 150 }, (_, i) => `word${i}`).join(" ") + "\n- list item",
    summary: "SSC has released the CGL 2026 notification for 14,582 posts. Apply online before 31 December 2026 on the official site.",
    metaTitle: "SSC CGL 2026 Notification - 14582 Posts, Apply Online",
    metaDescription: "SSC CGL 2026: 14,582 vacancies. Check eligibility, age limit, fee and selection process and apply online before the last date of 31 December.",
    autoDescription: false,
    focusKeyword: null,
    tldr: null,
    faqCount: 2,
    noindex: false,
    hasImage: true,
    primaryDate: new Date("2026-12-31"),
    closesAt: new Date("2026-12-31"),
    officialLink: "https://ssc.gov.in/notice.pdf",
    facts: { vacancies: true, lastDate: true, fee: true, age: true },
    schemaMissing: [],
    thin: false,
    updatedAt: new Date("2026-12-01"),
    createdAt: new Date("2026-11-20"),
    vars: { title: "SSC CGL 2026 Notification", type: "Gov job", site: "ChayanJobs" },
    ...over,
  }
}

const rules = (d: SeoDoc) => auditDoc(d, NOW).issues.map((i) => i.rule)

describe("auditDoc", () => {
  it("gives a complete page full marks", () => {
    const r = auditDoc(doc(), NOW)
    expect(r.issues).toEqual([])
    expect(r.seoScore).toBe(100)
    expect(r.aiScore).toBe(100)
  })

  it("flags title length problems", () => {
    expect(rules(doc({ metaTitle: "" }))).toContain("title_missing")
    expect(rules(doc({ metaTitle: "Short" }))).toContain("title_short")
    expect(rules(doc({ metaTitle: "x".repeat(80) }))).toContain("title_long")
  })

  it("flags missing / auto descriptions", () => {
    expect(rules(doc({ metaDescription: "" }))).toContain("desc_missing")
    expect(rules(doc({ autoDescription: true }))).toContain("desc_auto")
  })

  it("marks thin pages critical", () => {
    const r = auditDoc(doc({ thin: true }), NOW)
    expect(r.criticalCount).toBe(1)
    expect(r.seoScore).toBe(75)
  })

  it("flags expired pages that are still indexable, but not when noindexed", () => {
    const expired = doc({ closesAt: new Date("2026-11-01") })
    expect(rules(expired)).toContain("expired_indexed")
    expect(auditDoc(expired, NOW).issues.find((i) => i.rule === "expired_indexed")?.severity).toBe("warning")
    expect(rules(doc({ closesAt: new Date("2026-11-01"), noindex: true }))).not.toContain("expired_indexed")
  })

  it("checks AI readiness separately from SEO", () => {
    const r = auditDoc(doc({ summary: null, tldr: null, faqCount: 0, facts: { a: false, b: false, c: false, d: true } }), NOW)
    const ids = r.issues.map((i) => i.rule)
    expect(ids).toEqual(expect.arrayContaining(["ai_no_direct_answer", "ai_no_faq", "ai_few_facts"]))
    expect(r.seoScore).toBe(100)
    expect(r.aiScore).toBeLessThan(80)
  })

  it("a TL;DR override counts as the direct answer", () => {
    expect(rules(doc({ summary: null, tldr: "x".repeat(90) }))).not.toContain("ai_no_direct_answer")
  })

  it("reports missing schema fields and sources", () => {
    const ids = rules(doc({ schemaMissing: ["validThrough"], officialLink: null }))
    expect(ids).toContain("schema_validThrough")
    expect(ids).toContain("no_official_source")
  })

  it("checks the focus keyword", () => {
    expect(rules(doc({ focusKeyword: "railway jobs" }))).toContain("keyword_not_in_title")
    expect(rules(doc({ focusKeyword: "ssc cgl 2026" }))).not.toContain("keyword_not_in_title")
  })

  it("judges word count by content type", () => {
    const short = "a few words only"
    expect(rules(doc({ body: short }))).not.toContain("low_word_count")
    expect(auditDoc(doc({ type: "BLOG", body: short }), NOW).issues.find((i) => i.rule === "low_word_count")?.severity).toBe("warning")
    expect(auditDoc(doc({ type: "RESULT", body: short }), NOW).issues.find((i) => i.rule === "low_word_count")?.severity).toBe("info")
  })

  it("never goes below zero", () => {
    const r = auditDoc(doc({ metaTitle: "", metaDescription: "", thin: true, schemaMissing: ["a", "b", "c", "d", "e", "f"], officialLink: null }), NOW)
    expect(r.seoScore).toBe(0)
  })
})

describe("markDuplicateTitles", () => {
  it("marks live pages sharing a title", () => {
    const a = { doc: doc({ id: "a" }), audit: auditDoc(doc({ id: "a" }), NOW) }
    const b = { doc: doc({ id: "b", metaTitle: "ssc cgl 2026 notification – 14582 posts, apply online!" }), audit: auditDoc(doc({ id: "b" }), NOW) }
    const c = { doc: doc({ id: "c", metaTitle: "Something else entirely here ok" }), audit: auditDoc(doc({ id: "c" }), NOW) }
    expect(markDuplicateTitles([a, b, c])).toBe(2)
    expect(a.audit.issues.map((i) => i.rule)).toContain("duplicate_title")
    expect(c.audit.issues.map((i) => i.rule)).not.toContain("duplicate_title")
  })
})

describe("helpers", () => {
  it("strips html and counts words", () => {
    expect(stripHtml("<p>Hello&nbsp;<b>world</b></p><script>x()</script>")).toBe("Hello world")
    expect(wordCount("one two  three - ")).toBe(3)
  })
  it("site health drops with critical pages", () => {
    expect(siteHealth([{ seoScore: 90, criticalCount: 0 }])).toBe(90)
    expect(siteHealth([{ seoScore: 90, criticalCount: 1 }, { seoScore: 90, criticalCount: 0 }])).toBe(75)
    expect(siteHealth([])).toBe(0)
  })
})
