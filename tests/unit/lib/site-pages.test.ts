import { existsSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { sitePages } from "@/lib/site-pages"

describe("sitePages", () => {
  it("lists every guide and tool once, with its text", () => {
    const pages = sitePages()
    expect(new Set(pages.map((page) => page.url)).size).toBe(pages.length)
    expect(new Set(pages.map((page) => page.kind))).toEqual(new Set(["guide", "tool"]))
    for (const page of pages) expect(page.title && page.secondary && page.body).toBeTruthy()
  })

  it("only lists tools that have a page", () => {
    const tools = sitePages().filter((page) => page.kind === "tool")
    for (const tool of tools) expect(existsSync(`src/app/(site)/(public)${tool.url}/page.tsx`), tool.url).toBe(true)
  })
})
