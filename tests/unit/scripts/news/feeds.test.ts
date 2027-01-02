import { describe, expect, it, vi } from "vitest"
import { articleText, parseFeed, readHeadlines, type GetPage } from "../../../../scripts/news/feeds"
import { NOW, outlet } from "./fixtures"

const site = outlet("daily")
const item = (link: string, date = "Sat, 02 Jan 2027 10:00:00 GMT") => `<item><title><![CDATA[Dam &amp; river]]></title><link>${link}</link><description><![CDATA[<p>Water <b>rises</b></p>]]></description><pubDate>${date}</pubDate></item>`
const feed = (...items: string[]) => `<rss><channel>${items.join("")}</channel></rss>`

function webSite(pages: Record<string, string>): GetPage {
  return vi.fn(async (url: string) => ({ status: url in pages ? 200 : 404, body: Buffer.from(pages[url] ?? ""), url })) as unknown as GetPage
}

describe("parseFeed", () => {
  it("reads plain text from RSS", () => {
    expect(parseFeed(feed(item("https://www.daily.example/a")), site, NOW)[0]).toMatchObject({ title: "Dam & river", summary: "Water rises" })
  })

  it("reads RDF, where the address can be an attribute and the date has another name", () => {
    const rdf = `<rdf:RDF><item rdf:about="https://daily.example/b"><title>Dam</title><dc:date>2027-01-02T11:00:00Z</dc:date></item></rdf:RDF>`
    expect(parseFeed(rdf, site, NOW)).toMatchObject([{ url: "https://daily.example/b", publishedAt: new Date("2027-01-02T11:00:00Z") }])
  })

  it("leaves out old items and links to other sites", () => {
    const xml = feed(item("https://daily.example/old", "Thu, 31 Dec 2026 10:00:00 GMT"), item("https://notdaily.example/a"), item("javascript:alert(1)"))
    expect(parseFeed(xml, site, NOW)).toEqual([])
  })
})

describe("readHeadlines", () => {
  const pages = { "https://daily.example/rss": feed(item("https://daily.example/a"), item("https://daily.example/a")) }

  it("lists a report once and survives an outlet that does not answer", async () => {
    expect(await readHeadlines([site, outlet("offline")], NOW, webSite(pages))).toHaveLength(1)
  })

  it("does not use a publisher that refuses AI readers", async () => {
    const robots = { "https://daily.example/robots.txt": "User-agent: ClaudeBot\nDisallow: /" }
    expect(await readHeadlines([site], NOW, webSite({ ...pages, ...robots }))).toEqual([])
  })
})

it("reads the paragraphs of an article and not its menus", () => {
  const long = "The dam opened its gates on Saturday after three days of rain."
  expect(articleText(`<nav><p>${long} Menu</p></nav><article><p>${long}</p><p>Share</p></article><p>${long} Elsewhere</p>`)).toBe(long)
})
