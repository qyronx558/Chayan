import type { Draft } from "../../../../scripts/news/draft"
import type { Headline, SourceText } from "../../../../scripts/news/feeds"
import type { Outlet } from "../../../../scripts/news/outlets"

export const NOW = new Date("2027-01-02T12:00:00Z")

export const outlet = (name: string, over: Partial<Outlet> = {}): Outlet => ({ name, owner: name, hosts: [`${name}.example`], feeds: [`https://${name}.example/rss`], ...over })

export const headline = (from: Outlet, title = "Bridge opens in Patna"): Headline => ({ outlet: from, title, summary: "A new bridge", url: `https://${from.name}.example/bridge`, publishedAt: NOW })

const REPORT = Array.from({ length: 90 }, (_, index) => `report${index}`).join(" ")
export const source = (from: Outlet, text = `${REPORT} The bridge is 4500 metres long.`): SourceText => ({ headline: headline(from), text })

const words = (count: number) => Array.from({ length: count }, (_, index) => `word${String.fromCharCode(97 + (index % 26))}${String.fromCharCode(97 + Math.floor(index / 26))}`).join(" ")

export const draft = (over: Partial<Draft> = {}): Draft => ({
  title: "A new bridge over the Ganga opens in Patna",
  excerpt: "The bridge links two districts that were hours apart until now.",
  whatHappened: [`The bridge is 4,500 metres long. ${words(150)}`],
  whyItMatters: [words(110)],
  background: [],
  whatNext: [],
  tags: ["Patna"],
  ...over,
})
