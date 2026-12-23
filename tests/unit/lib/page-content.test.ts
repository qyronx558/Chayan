import { describe, expect, it } from "vitest"
import { hasVisibleContent } from "@/lib/page-content"

describe("hasVisibleContent", () => {
  it("rejects a page that JavaScript fills in later", () => {
    const shell = `<html><head><title>Bihar Public Service Commission</title></head><body><app-root></app-root><script>var a="long enough to look like text"</script></body></html>`
    expect(hasVisibleContent(shell)).toBe(false)
  })

  it("does not count text or frames that only show without JavaScript", () => {
    expect(hasVisibleContent(`<body><noscript>You need to enable JavaScript<iframe src="/t"></iframe></noscript></body>`)).toBe(false)
  })

  it("rejects an empty document", () => {
    expect(hasVisibleContent("")).toBe(false)
  })

  it("accepts a page with readable text", () => {
    expect(hasVisibleContent("<body><p>Notification for the post of Assistant</p></body>")).toBe(true)
  })

  it("accepts pages made of images, frames or form fields", () => {
    expect(hasVisibleContent(`<img src="notice.jpg">`)).toBe(true)
    expect(hasVisibleContent(`<frameset><frame src="main.htm"></frameset>`)).toBe(true)
    expect(hasVisibleContent(`<form><input name="roll"></form>`)).toBe(true)
  })

  it("keeps the text around several scripts", () => {
    expect(hasVisibleContent("<script>a</script>Admit card<script>b</script> download page")).toBe(true)
  })

  it("stops at an element that is never closed", () => {
    expect(hasVisibleContent("<script>the rest of this page is all script")).toBe(false)
  })
})
