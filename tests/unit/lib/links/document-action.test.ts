import { describe, expect, it } from "vitest"
import { extraDocumentActions, primaryDocumentAction } from "@/lib/links/document-action"

const source = { links: [], fileLabel: "Download Admit Card", viewerHref: "/admit-card/x/view" }

describe("primaryDocumentAction", () => {
  it("shows a file in our viewer", () => {
    expect(primaryDocumentAction({ ...source, kind: "admit-card", fileUrl: "https://a.gov.in/card.pdf" })).toEqual({
      url: "https://a.gov.in/card.pdf", label: "Download Admit Card", viewerHref: "/admit-card/x/view",
    })
  })

  it("opens a login page on the official site", () => {
    expect(primaryDocumentAction({ ...source, kind: "admit-card", fileUrl: "https://a.gov.in/login" })).toMatchObject({ url: "https://a.gov.in/login", viewerHref: null })
  })

  it("falls back to the labelled link, never to an admission form", () => {
    const links = [{ role: "result" as const, label: "", url: "https://a.gov.in/result" }, { role: "admission" as const, label: "", url: "https://a.gov.in/admit" }]
    expect(primaryDocumentAction({ ...source, links, kind: "result", fileUrl: null })?.label).toBe("Check result")
    expect(primaryDocumentAction({ ...source, links, kind: "admission", fileUrl: null })).toBeNull()
    expect(extraDocumentActions("admission", links)).toEqual([{ url: "https://a.gov.in/admit", label: "Apply for admission" }])
  })
})
