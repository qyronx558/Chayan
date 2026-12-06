import { describe, expect, it } from "vitest"
import { checkGrounding, checkNumbersPreserved, numberTokens, ungrounded } from "@/lib/seo-agent/verify/grounding"
import { checkProtectedFields } from "@/lib/seo-agent/verify/protected"
import { checkPolicy, keywordDensity } from "@/lib/seo-agent/verify/policy"
import { checkMeaningful, checkUnique, nearDuplicates } from "@/lib/seo-agent/verify/similarity"
import { criticCheck, parseCritic } from "@/lib/seo-agent/verify/critic"
import { scoreChange } from "@/lib/seo-agent/verify/score"
import { allPassed, riskOf, verifyDraft } from "@/lib/seo-agent/verify/index"
import { jobDoc, NOW } from "./fixtures"

const SOURCE = "SSC has released the CGL 2026 notification for 14,582 posts. Apply before 31 December 2026. Fee Rs 100."

describe("grounding (gate 2)", () => {
  it("reads numbers as written", () => {
    expect(numberTokens("14,582 posts, fee 100, 15/01/2026.")).toEqual(["14,582", "100", "15/01/2026"])
  })

  it("accepts facts that are in the page, however they are formatted", () => {
    expect(ungrounded("CGL 2026: 14582 posts, last date 31 December", SOURCE)).toEqual([])
    expect(checkGrounding("SSC CGL 2026 - apply for 14,582 posts", SOURCE).status).toBe("pass")
  })

  it("fails a hallucinated number, date or organisation", () => {
    expect(ungrounded("15,000 posts", SOURCE)).toContain("15,000")
    expect(ungrounded("Apply before 15 January", SOURCE)).toContain("15 January")
    expect(ungrounded("IBPS PO notification", SOURCE)).toContain("IBPS")
    const c = checkGrounding("SSC CGL 2026: 20,000 posts, fee Rs 500", SOURCE)
    expect(c.status).toBe("fail")
    expect(c.detail).toMatch(/20,000/)
  })

  it("ignores single digits (\"3 steps\") but not years", () => {
    expect(ungrounded("Apply in 3 steps", SOURCE)).toEqual([])
    expect(ungrounded("CGL 2027", SOURCE)).toContain("2027")
  })

  it("body edits keep exactly the same numbers", () => {
    expect(checkNumbersPreserved("14,582 posts by 31-12-2026", "Apply for 14582 posts by 31/12/2026").status).toBe("pass")
    expect(checkNumbersPreserved("14,582 posts", "15,000 posts").status).toBe("fail")
    expect(checkNumbersPreserved("14,582 posts, fee 100", "14,582 posts").detail).toMatch(/removed/)
  })
})

describe("protected fields (gate 1)", () => {
  it("lets each agent write only its own fields", () => {
    expect(checkProtectedFields("meta", "JOB", { seo: { metaTitle: "x", metaDescription: "y" } }).status).toBe("pass")
    expect(checkProtectedFields("meta", "JOB", { seo: { tldr: "x" } }).status).toBe("fail")
    expect(checkProtectedFields("answer", "JOB", { seo: { metaTitle: "x" } }).status).toBe("fail")
  })

  it("blocks fact fields whatever the model returns", () => {
    const c = checkProtectedFields("body", "JOB", { content: { lastDate: "2027-01-01", summary: "ok" } })
    expect(c.status).toBe("fail")
    expect(c.detail).toMatch(/lastDate/)
    expect(checkProtectedFields("meta", "JOB", { content: { summary: "x" } }).status).toBe("fail")
  })

  it("gives the body agent only the type's text fields", () => {
    expect(checkProtectedFields("body", "BLOG", { content: { content: "<p>x</p>", excerpt: "y" } }).status).toBe("pass")
    expect(checkProtectedFields("body", "JOB", { content: { content: "<p>x</p>" } }).status).toBe("fail")
  })
})

describe("policy (gate 4)", () => {
  const meta = (title: string, description = "SSC CGL 2026: 14,582 vacancies. Check eligibility, age limit, fee and the selection process, then apply online.") =>
    checkPolicy({ texts: [{ field: "metaTitle", value: title }, { field: "metaDescription", value: description }], faq: null, focusKeyword: null })
  const byId = (checks: ReturnType<typeof meta>, id: string) => checks.find((c) => c.id === id)?.status

  it("passes honest metadata", () => {
    const r = meta("SSC CGL 2026 Notification: 14,582 Posts, Apply Online")
    expect(byId(r, "clickbait")).toBe("pass")
    expect(byId(r, "stuffing")).toBe("pass")
  })

  it("fails clickbait, false promises and shouting", () => {
    expect(byId(meta("SSC CGL 2026: Guaranteed Job, Apply Now"), "clickbait")).toBe("fail")
    expect(byId(meta("SSC CGL 2026 Notification!! Apply"), "clickbait")).toBe("fail")
    expect(byId(checkPolicy({ texts: [{ field: "metaTitle", value: "SSC CGL 2026 easy pass" }], faq: null, bannedExtra: ["easy pass"] }), "clickbait")).toBe("fail")
  })

  it("fails keyword stuffing in the title and in long text", () => {
    expect(byId(meta("SSC jobs SSC jobs SSC jobs: notification"), "stuffing")).toBe("fail")
    const stuffed = Array.from({ length: 30 }, () => "ssc cgl apply now today").join(" ")
    expect(keywordDensity(stuffed, "ssc cgl")).toBeGreaterThan(0.3)
    expect(byId(checkPolicy({ texts: [{ field: "tldr", value: stuffed }], faq: null, focusKeyword: "ssc cgl" }), "stuffing")).toBe("fail")
  })

  it("only warns about lengths (a human decides)", () => {
    expect(byId(meta("SSC"), "length")).toBe("warn")
  })

  it("requires a valid, plain-text FAQ so the schema matches the page", () => {
    const ok = [
      { q: "What is the last date for SSC CGL 2026?", a: "The last date to apply is 31 December 2026." },
      { q: "How many posts are there?", a: "There are 14,582 posts in SSC CGL 2026." },
    ]
    expect(byId(checkPolicy({ texts: [], faq: ok }), "faq")).toBe("pass")
    expect(byId(checkPolicy({ texts: [], faq: [ok[0]] }), "faq")).toBe("fail")
    expect(byId(checkPolicy({ texts: [], faq: [ok[0], { q: "Fee", a: "The application fee is Rs 100 for all." }] }), "faq")).toBe("fail")
    expect(byId(checkPolicy({ texts: [], faq: [ok[0], { q: "Fee?", a: "<b>Rs 100</b> for general candidates." }] }), "faq")).toBe("fail")
  })

  it("fails hidden text, unsafe markup and removed links in HTML", () => {
    const before = '<p>Apply at <a href="https://ssc.gov.in/notice.pdf">the notice</a>.</p>'
    const html = (value: string) => checkPolicy({ texts: [{ field: "content", value, before, html: true }], faq: null, officialLink: "https://ssc.gov.in/notice.pdf" })
    const fine = html('<h2>How to apply</h2><p>Apply at <a href="https://ssc.gov.in/notice.pdf">the notice</a>.</p>')
    expect(fine.every((c) => c.status === "pass")).toBe(true)
    expect(html(`${before}<p style="display:none">ssc cgl ssc cgl</p>`).find((c) => c.id === "markup:content")?.status).toBe("fail")
    expect(html(`${before}<script>alert(1)</script>`).find((c) => c.id === "markup:content")?.status).toBe("fail")
    const lost = html("<p>Apply on the official site.</p>")
    expect(lost.find((c) => c.id === "links:content")?.status).toBe("fail")
    expect(lost.find((c) => c.id === "official")?.status).toBe("fail")
  })
})

describe("scaled content (gate 5)", () => {
  it("flags near-duplicate drafts within a batch", () => {
    const a = "This notification explains the eligibility, age limit, application fee and the full selection process for every candidate in detail"
    const b = "This notification explains the eligibility, age limit, application fee and the full selection process for every candidate in detail today"
    const c = "Railway recruitment opens for loco pilots with a written test, a medical exam and document verification across all zones this year"
    expect(nearDuplicates([a, b, c])).toEqual([-1, 0, -1])
    expect(checkUnique(0, "Other page").status).toBe("fail")
    expect(checkUnique(-1).status).toBe("pass")
  })

  it("requires a meaningful change", () => {
    const long = "Staff Selection Commission has released the notification for graduate level posts across central ministries and departments, and candidates can read the eligibility, age limit, fee and selection process below before they apply online on the official website"
    expect(checkMeaningful(long, long.replace("below", "here")).status).toBe("fail")
    expect(checkMeaningful("", "A new summary").status).toBe("pass")
    expect(checkMeaningful("Old summary of the page", "A clearer summary: who can apply and how").status).toBe("pass")
  })
})

describe("AI reviewer (gate 6)", () => {
  it("never trusts the model's own pass flag alone", () => {
    const v = parseCritic({
      items: [
        { id: "a", pass: true, scores: { accuracy: 10, helpfulness: 8, policy: 10, natural: 8 }, reasons: [] },
        { id: "b", pass: true, scores: { accuracy: 6, helpfulness: 9, policy: 10, natural: 9 }, reasons: ["date unclear"] },
        { id: "c", pass: false, scores: { accuracy: 10, helpfulness: 10, policy: 10, natural: 10 } },
        { pass: true },
      ],
    })
    expect(v.get("a")?.pass).toBe(true)
    expect(v.get("b")?.pass).toBe(false)
    expect(v.get("c")?.pass).toBe(false)
    expect(v.size).toBe(3)
  })

  it("treats garbage or a missing verdict as a rejection", () => {
    expect(parseCritic("nonsense").size).toBe(0)
    expect(criticCheck(undefined).status).toBe("fail")
  })
})

describe("score gate (gate 3) and the whole verifier", () => {
  const good = { seo: { metaTitle: "SSC CGL 2026 Notification: 14,582 Posts, Apply Online", metaDescription: "SSC CGL 2026: 14,582 posts for graduates aged 18 to 32. Check eligibility, fee and selection process, then apply before 31 December 2026.", focusKeyword: "ssc cgl 2026" } }

  it("passes a draft that fixes the title", () => {
    const s = scoreChange(jobDoc(), good, "improve", NOW)
    expect(s.after.seoScore).toBeGreaterThan(s.before.seoScore)
    expect(s.check.status).toBe("pass")
  })

  it("rejects a change with no measurable gain", () => {
    const d = jobDoc()
    expect(scoreChange(d, { seo: { metaTitle: d.metaTitle } }, "improve", NOW).check.status).toBe("fail")
  })

  it("verifies a clean draft end to end", () => {
    const r = verifyDraft({ agent: "meta", doc: jobDoc(), change: good, now: NOW })
    expect(r.checks.filter((c) => c.status === "fail")).toEqual([])
    expect(r.passed).toBe(true)
    expect(allPassed(r.checks)).toBe(true)
    expect(riskOf("meta", r.checks)).toBe(r.checks.some((c) => c.status === "warn") ? "medium" : "low")
  })

  it("blocks a draft with an invented fact even when the score improves", () => {
    const bad = { seo: { ...good.seo, metaDescription: "SSC CGL 2026: 20,000 posts. Apply before 15 January 2027 for a central government job with good pay." } }
    const r = verifyDraft({ agent: "meta", doc: jobDoc(), change: bad, now: NOW })
    expect(r.passed).toBe(false)
    expect(r.checks.find((c) => c.id === "grounding")?.status).toBe("fail")
  })

  it("body edits are always high risk", () => {
    expect(riskOf("body", [])).toBe("high")
  })
})
