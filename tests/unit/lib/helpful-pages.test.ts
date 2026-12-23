import { describe, expect, it } from "vitest"
import { HELPFUL_URLS, helpfulPages } from "@/lib/helpful-pages"
import type { SearchKind } from "@/lib/search-types"

describe("helpfulPages", () => {
  it.each(Object.entries(HELPFUL_URLS))("finds every page chosen for %s", (kind, urls) => {
    expect(helpfulPages(kind as SearchKind).map((page) => page.url)).toEqual(urls)
  })

  it("has nothing to add to a guide", () => {
    expect(helpfulPages("guide")).toEqual([])
  })
})
