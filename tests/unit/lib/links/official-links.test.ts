import { describe, expect, it } from "vitest"
import { importantLinkRows, isApplicationPage, isGeneralCareersPage, parseOfficialLinks } from "@/lib/links/official-links"

describe("isApplicationPage", () => {
  it.each([
    "https://upsconline.nic.in/",
    "https://ibpsonline.ibps.in/crppo26/",
    "https://apply.example.gov.in",
    "https://ssc.gov.in/login",
    "https://bpsc.bih.nic.in/?page=apply",
    "https://portal.gov.in/#/register",
  ])("accepts %s", (url) => expect(isApplicationPage(url)).toBe(true))

  it.each([
    "https://patna.nic.in/",
    "https://www.ssc.gov.in",
    "https://ssc.gov.in/index.php",
    "https://patna.nic.in/notice.pdf",
    "https://patna.nic.in/form.PDF?v=2",
    "https://patna.nic.in/Application%20Form.docx",
    "javascript:alert(1)",
    null,
  ])("rejects %s", (url) => expect(isApplicationPage(url)).toBe(false))
})

describe("isGeneralCareersPage", () => {
  it("tells the list of jobs from one job", () => {
    expect(isGeneralCareersPage("https://acme.com/careers")).toBe(true)
    expect(isGeneralCareersPage("https://acme.com/")).toBe(true)
    expect(isGeneralCareersPage("https://acme.com/careers/staff-engineer")).toBe(false)
    expect(isGeneralCareersPage("https://stripe.com/jobs?gh_jid=123")).toBe(false)
  })
})

describe("parseOfficialLinks", () => {
  it("drops unusable entries", () => {
    const stored = [{ role: "apply", label: "Apply", url: "https://a.gov.in/x" }, { role: "nope", url: "https://a.gov.in" }, { role: "apply", url: "javascript:1" }, null]
    expect(parseOfficialLinks(stored)).toEqual([{ role: "apply", label: "Apply", url: "https://a.gov.in/x" }])
    expect(parseOfficialLinks("text")).toEqual([])
  })
})

describe("importantLinkRows", () => {
  it("orders links, names them and lists each address once", () => {
    const rows = importantLinkRows(
      [{ role: "website", label: "", url: "https://a.gov.in/" }, { role: "apply", label: "", url: "https://a.gov.in/apply" }],
      { website: "https://a.gov.in/", notification: "https://a.gov.in/n.pdf" },
    )
    expect(rows.map((row) => [row.label, row.url])).toEqual([
      ["Apply online", "https://a.gov.in/apply"],
      ["Official notification", "https://a.gov.in/n.pdf"],
      ["Official website", "https://a.gov.in/"],
    ])
  })
})
