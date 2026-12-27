import { describe, expect, it } from "vitest"
import { findDisagreements, settle } from "@/lib/ingest/consensus"
import { groundExtraction, linkEvidence } from "@/lib/ingest/grounding"
import { matchJob } from "@/lib/ingest/match"
import { isStaleListing } from "@/lib/ingest/normalize"
import { printedDates, printedUrls, unplacedDates } from "@/lib/ingest/printed-facts"
import { assessQuality } from "@/lib/ingest/quality"
import { NOTICE_TEXT, extraction } from "./fixtures"

describe("printed facts", () => {
  it("finds dates in every common spelling, day first", () => {
    expect(printedDates("05/11/2026, 5.12.26, 7th December 2026, ०८/१२/२०२६, 31/02/2026")).toEqual(["2026-11-05", "2026-12-05", "2026-12-07", "2026-12-08"])
  })

  it("finds web addresses without the sentence's punctuation", () => {
    expect(printedUrls("Apply at www.bpsc.gov.in/apply. See https://a.gov.in/x?id=2, or (https://b.nic.in)")).toEqual([
      "https://www.bpsc.gov.in/apply", "https://a.gov.in/x?id=2", "https://b.nic.in",
    ])
  })

  it("reports coming dates that were neither placed nor explained", () => {
    const text = "Apply till 30/11/2026. Fee till 02/12/2026. Rules of 01/01/2020. Meeting 09/12/2026."
    const read = extraction({ leftOut: [{ value: "09/12/2026", reason: "internal meeting" }] })
    expect(unplacedDates(text, read, "2026-11-14")).toEqual(["2026-12-02"])
  })
})

describe("linkEvidence", () => {
  const isEvidenced = linkEvidence("Visit www.bpsc.gov.in or https://online.bpsc.gov.in/apply/\n12 for the form.", [{ url: "https://x.gov.in/form?id=3", label: "" }])

  it("accepts the exact address, also when it breaks over two lines", () => {
    expect(isEvidenced("https://online.bpsc.gov.in/apply/12")).toBe(true)
    expect(isEvidenced("http://x.gov.in/form?id=3")).toBe(true)
    expect(isEvidenced("https://bpsc.gov.in/")).toBe(true)
  })

  it("rejects another page of a printed site", () => {
    expect(isEvidenced("https://bpsc.gov.in/apply")).toBe(false)
    expect(isEvidenced("https://online.bpsc.gov.in/apply/1")).toBe(false)
    expect(isEvidenced("https://x.gov.in/form?id=4")).toBe(false)
  })
})

describe("grounding of the new facts", () => {
  it("drops invented links, emails and vacancy rows", () => {
    const { extraction: kept, dropped } = groundExtraction(
      extraction({
        applicationEmail: "fake@patna.nic.in",
        officialLinks: [{ role: "website", label: "", url: "https://patna.nic.in/" }, { role: "apply", label: "", url: "https://patna.nic.in/apply" }],
        vacancies: [{ post: "Staff Nurse", category: "UR", count: 11 }],
      }),
      NOTICE_TEXT,
      [],
    )
    expect(kept.officialLinks.map((link) => link.role)).toEqual(["website"])
    expect(kept.applicationEmail).toBeNull()
    expect(kept.vacancies).toEqual([])
    expect(dropped).toEqual(expect.arrayContaining(["applicationEmail", "vacancies"]))
  })

  it("keeps vacancy rows that are printed", () => {
    const vacancies = [{ post: "Staff Nurse", category: "UR", count: 10 }]
    expect(groundExtraction(extraction({ vacancies }), NOTICE_TEXT, []).extraction.vacancies).toEqual(vacancies)
  })
})

describe("consensus", () => {
  const first = extraction()
  const second = { ...first, lastDate: "2026-12-30", examDate: "2027-01-10" }
  const disagreements = findDisagreements(first, second)

  it("lists only the facts that differ", () => {
    expect(findDisagreements(first, { ...first })).toEqual([])
    expect(disagreements.map((entry) => entry.field)).toEqual(["lastDate", "examDate"])
  })

  it("applies the referee's rulings and leaves out an unclear optional date", () => {
    const result = settle(first, disagreements, [{ field: "lastDate", answer: "second", quote: "30/12/2026" }, { field: "examDate", answer: "unclear", quote: null }])
    expect(result).toMatchObject({ agreed: true, extraction: { lastDate: "2026-12-30", examDate: null } })
  })

  it("rejects the notice when the last date stays unclear or has no ruling", () => {
    expect(settle(first, disagreements, [])).toEqual({ agreed: false, unclear: ["lastDate"] })
  })
})

describe("matchJob", () => {
  const jobs = [
    { id: "a", title: "BPSC Assistant Engineer Civil Recruitment 2026", advertisementNo: "32/2026", department: "Bihar Public Service Commission" },
    { id: "b", title: "BPSC Assistant Engineer Mechanical Recruitment 2026", advertisementNo: "33/2026", department: "Bihar Public Service Commission" },
  ]
  it("matches by advertisement number first", () => {
    expect(matchJob({ title: "Corrigendum", advertisementNo: "Advt. No. 33/2026", department: "Bihar Public Service Commission" }, jobs)).toBe("b")
  })
  it("never matches another department's job that has the same number", () => {
    const rssb = [{ id: "r", title: "RSSB Junior Engineer Recruitment 2026", advertisementNo: "10/2026", department: "Rajasthan Staff Selection Board" }]
    const notice = { title: "APGCL Junior Manager (Instrumentation) Screening Test Candidate List 2026", advertisementNo: "10/2026", department: "Assam Public Service Commission" }
    expect(matchJob(notice, rssb)).toBeNull()
    expect(matchJob({ title: "Corrigendum", advertisementNo: "10/2026", department: null }, rssb)).toBeNull()
  })
  it("matches by title when only one job fits", () => {
    expect(matchJob({ title: "BPSC Assistant Engineer Civil Admit Card 2026", advertisementNo: null }, jobs)).toBe("a")
  })
  it("gives up when two jobs fit equally", () => {
    expect(matchJob({ title: "BPSC Assistant Engineer Result 2026", advertisementNo: null }, jobs)).toBeNull()
    expect(matchJob({ title: "UPSC NDA Result", advertisementNo: null }, jobs)).toBeNull()
  })
})

describe("archive files", () => {
  it("recognises old years in the address when no date is printed", () => {
    const listing = (url: string, title = "Staff nurse result") => isStaleListing({ title, url }, "2026-12-27")
    expect(listing("https://a.gov.in/2014/05/result.pdf")).toBe(true)
    expect(listing("https://a.gov.in/2025/05/result.pdf")).toBe(false)
    expect(listing("https://a.gov.in/2014/05/result.pdf", "Result 2026")).toBe(false)
    expect(listing("https://a.gov.in/doc/201412345.pdf")).toBe(false)
  })
})

describe("confirmed scans", () => {
  const scan = {
    kind: "jobs" as const, title: "District Health Society Patna Staff Nurse Recruitment 2026", department: "DHS", summary: extraction().summary, lastDate: "2026-11-30",
    officialNotification: "https://patna.nic.in/n.pdf", applyLink: null, officialWebsite: null, facts: { ...extraction(), importantDates: [] }, sourceText: "", grounded: false, verifiedRatio: 0, llmConfidence: 0.95,
  }
  it("may be published only after two matching readings", () => {
    expect(assessQuality(scan, "2026-11-14").flags).toContain("scanned notice - facts not machine-verified")
    expect(assessQuality({ ...scan, confirmed: true }, "2026-11-14").flags).toEqual([])
  })
})
