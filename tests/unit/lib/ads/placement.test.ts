import { describe, expect, it } from "vitest"
import { canShowAds, documentBlocksAds } from "@/lib/ads/placement"

describe("canShowAds", () => {
  it.each(["/", "/jobs", "/apply/ssc-cgl-2026", "/result/ssc-cgl", "/private-jobs/acme-dev", "/blog/how-to", "/search", "/viewer", "/result/review"])(
    "allows content page %s",
    (path) => expect(canShowAds(path)).toBe(true)
  )

  it.each([
    "/admin",
    "/admin/jobs",
    "/profile",
    "/applications/x",
    "/blog/search",
    "/bookmarks",
    "/employer/studio",
    "/browse",
    "/unsubscribe",
    "/login",
    "/register",
    "/reset-password",
    "/connect/claude",
    "/api/jobs",
    "/result/ssc-cgl/view",
    "/admit-card/x/view/",
    "/apply/ssc-cgl/start",
    "/private-jobs/acme-dev/apply",
  ])("blocks %s", (path) => expect(canShowAds(path)).toBe(false))

  it("blocks when the path is unknown", () => {
    expect(canShowAds(null)).toBe(false)
    expect(canShowAds("")).toBe(false)
  })

  it("does not treat lookalike prefixes as blocked", () => {
    expect(canShowAds("/administrators-guide")).toBe(true)
    expect(canShowAds("/browsers")).toBe(true)
  })
})

describe("documentBlocksAds", () => {
  function docWith({ robots, marker = false }: { robots?: string; marker?: boolean }) {
    return {
      querySelector: (selector: string) => {
        if (selector === "[data-no-ads]") return marker ? ({} as Element) : null
        return robots === undefined ? null : ({ getAttribute: () => robots } as unknown as Element)
      },
    } as Pick<Document, "querySelector">
  }

  it("blocks a noindex page", () => {
    expect(documentBlocksAds(docWith({ robots: "noindex, follow" }))).toBe(true)
  })

  it("blocks a page with the no-ads marker", () => {
    expect(documentBlocksAds(docWith({ marker: true }))).toBe(true)
  })

  it("allows an indexable page", () => {
    expect(documentBlocksAds(docWith({ robots: "index, follow" }))).toBe(false)
    expect(documentBlocksAds(docWith({}))).toBe(false)
  })
})
