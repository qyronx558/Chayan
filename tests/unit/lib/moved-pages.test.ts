import { describe, expect, it } from "vitest"
import { MOVED_PAGES } from "@/lib/moved-pages"

describe("MOVED_PAGES", () => {
  it("reaches the final address in one step", () => {
    const sources = new Set(MOVED_PAGES.map((page) => page.source))
    expect(MOVED_PAGES.filter((page) => sources.has(page.destination))).toEqual([])
  })
})
