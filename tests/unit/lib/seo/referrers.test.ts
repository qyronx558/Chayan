import { describe, expect, it } from "vitest"
import { aiCrawlerFromUa, aiEngineFor, classifySource, classifyVisitSource } from "@/lib/seo/referrers"
import { citationPosition, domainOf } from "@/lib/seo/visibility"

describe("traffic sources", () => {
  it("detects AI engines before search engines", () => {
    expect(aiEngineFor("https://chatgpt.com/")).toBe("ChatGPT")
    expect(aiEngineFor(null, "chatgpt.com")).toBe("ChatGPT")
    expect(aiEngineFor("https://www.perplexity.ai/search?q=x")).toBe("Perplexity")
    expect(classifySource("https://gemini.google.com/app")).toBe("ai")
    expect(classifySource("https://www.google.com/")).toBe("search")
    expect(classifySource("https://l.facebook.com/")).toBe("social")
    expect(classifySource("")).toBe("direct")
    expect(classifySource("https://example.org/")).toBe("other")
  })
  it("treats a referrer from our own site as internal navigation", () => {
    expect(classifyVisitSource("https://chayanjobs.in/jobs", null, "chayanjobs.in")).toBe("internal")
    expect(classifyVisitSource("https://ChayanJobs.in/", null, "chayanjobs.in")).toBe("internal")
  })
  it("keeps campaign and external sources even on our own host", () => {
    expect(classifyVisitSource("https://chayanjobs.in/", "whatsapp", "chayanjobs.in")).toBe("social")
    expect(classifyVisitSource("https://www.google.com/", null, "chayanjobs.in")).toBe("search")
    expect(classifyVisitSource("not a url", null, "chayanjobs.in")).toBe("other")
  })
  it("recognises AI crawlers", () => {
    expect(aiCrawlerFromUa("Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)")).toBe("GPTBot")
    expect(aiCrawlerFromUa("Mozilla/5.0 Chrome")).toBeNull()
  })
})

describe("citations", () => {
  it("normalises domains", () => {
    expect(domainOf("https://www.ChayanJobs.com/apply/x")).toBe("chayanjobs.com")
    expect(domainOf("chayanjobs.com")).toBe("chayanjobs.com")
    expect(domainOf("")).toBeNull()
  })
  it("ranks our domain among distinct cited domains", () => {
    expect(citationPosition(["a.com", "a.com", "m.chayanjobs.com", "b.com"], "chayanjobs.com")).toBe(2)
    expect(citationPosition(["a.com"], "chayanjobs.com")).toBeNull()
  })
})
