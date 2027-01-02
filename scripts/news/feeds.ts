import * as cheerio from "cheerio"
import pLimit from "p-limit"
import { normalizeUrl } from "../../src/lib/ingest/normalize"
import { parseRobots, type politeGet } from "../ingest/http"
import type { Outlet } from "./outlets"

export interface Headline {
  outlet: Outlet
  title: string
  summary: string
  url: string
  publishedAt: Date
}

export type GetPage = typeof politeGet

const MAX_AGE_MS = 24 * 3_600_000
const MAX_PER_FEED = 30
const SUMMARY_LENGTH = 240
const MAX_SOURCE_LENGTH = 8_000
const MIN_PARAGRAPH_LENGTH = 40
const AI_READER = "claudebot"

const plainText = (html: string) => cheerio.load(html).text().replace(/\s+/g, " ").trim()

function addressOn(outlet: Outlet, link: string): string | null {
  const url = normalizeUrl(link)
  if (!url) return null
  const { hostname } = new URL(url)
  return outlet.hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`)) ? url : null
}

/** Reads RSS and RDF. An item without a date is taken as new, because such feeds list only the newest. */
export function parseFeed(xml: string, outlet: Outlet, now: Date): Headline[] {
  const $ = cheerio.load(xml, { xmlMode: true })
  const items = $("item").toArray().flatMap((element) => {
    const item = $(element)
    const title = plainText(item.children("title").text())
    const url = addressOn(outlet, item.children("link").text().trim() || item.attr("rdf:about") || "")
    const date = new Date(item.children("pubDate, dc\\:date").first().text().trim())
    const publishedAt = Number.isNaN(date.getTime()) ? now : date
    if (!title || !url || now.getTime() - publishedAt.getTime() > MAX_AGE_MS) return []
    return [{ outlet, title, url, publishedAt, summary: plainText(item.children("description").text()).slice(0, SUMMARY_LENGTH) }]
  })
  return items.slice(0, MAX_PER_FEED)
}

export async function refusesAiReaders(origin: string, get: GetPage): Promise<boolean> {
  const robots = await get(`${origin}/robots.txt`, { retries: 1 }).catch(() => null)
  return robots?.status === 200 && parseRobots(robots.body.toString("utf8"), AI_READER).includes("/")
}

async function readOutlet(outlet: Outlet, now: Date, get: GetPage): Promise<Headline[]> {
  const pages = await Promise.allSettled(outlet.feeds.map((feed) => get(feed, { retries: 1 })))
  const headlines = pages.flatMap((page) => (page.status === "fulfilled" && page.value.status === 200 ? parseFeed(page.value.body.toString("utf8"), outlet, now) : []))
  if (headlines.length === 0 || (await refusesAiReaders(new URL(headlines[0].url).origin, get))) return []
  return [...new Map(headlines.map((headline) => [headline.url, headline])).values()]
}

/** A feed that does not answer is left out; the other outlets still show what matters. */
export async function readHeadlines(outlets: Outlet[], now: Date, get: GetPage): Promise<Headline[]> {
  return (await Promise.all(outlets.map((outlet) => readOutlet(outlet, now, get)))).flat()
}

export interface SourceText {
  headline: Headline
  text: string
}

export function articleText(html: string): string {
  const $ = cheerio.load(html)
  $("script, style, nav, footer, aside, figure, form").remove()
  const paragraphsIn = (selector: string) =>
    $(selector).toArray().map((element) => $(element).text().replace(/\s+/g, " ").trim()).filter((text) => text.length >= MIN_PARAGRAPH_LENGTH).join("\n")
  return (paragraphsIn("article p") || paragraphsIn("main p") || paragraphsIn("p")).slice(0, MAX_SOURCE_LENGTH)
}

const pagesAtOnce = pLimit(4)

/** The text of each report. A page that cannot be read still counts with its summary from the feed. */
export function readSources(headlines: Headline[], get: GetPage): Promise<SourceText[]> {
  return Promise.all(
    headlines.map((headline) =>
      pagesAtOnce(async () => {
        const page = await get(headline.url, { retries: 1 }).catch(() => null)
        const text = page?.status === 200 ? articleText(page.body.toString("utf8")) : ""
        return { headline, text: text || headline.summary }
      })
    )
  )
}
