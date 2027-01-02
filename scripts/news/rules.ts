import { copiedRatio } from "../../src/lib/ingest/quality"
import type { NewsSource } from "../../src/lib/news/sources"
import type { Headline, SourceText } from "./feeds"
import { textOf, type Draft } from "./draft"

/** The limits that no agent can change. A story that breaks one is skipped, never queued. */

const MIN_OWNERS = 3
const MIN_OWNERS_WITH_OFFICIAL = 2
const MIN_READABLE_LENGTH = 500
const MIN_WORDS = 220
const MAX_WORDS = 1_000
const MAX_COPIED = 0.1
/** Small numbers are often words in the source. The fact-checking agent compares those. */
const SMALL_NUMBER = 12

const ownersOf = (headlines: Headline[]) => new Set(headlines.map(({ outlet }) => outlet.owner)).size
const hasOfficial = (headlines: Headline[]) => headlines.some(({ outlet }) => outlet.isOfficial)

/** Big means that several independent outlets report it, or an official body and one more. */
export function isBigEvent(headlines: Headline[]): boolean {
  return ownersOf(headlines) >= (hasOfficial(headlines) ? MIN_OWNERS_WITH_OFFICIAL : MIN_OWNERS)
}

/** Enough to write from: an official text, or full reports of two independent outlets. */
export function hasEnoughToRead(sources: SourceText[]): boolean {
  const readable = sources.filter(({ text }) => text.length >= MIN_READABLE_LENGTH).map(({ headline }) => headline)
  return hasOfficial(readable) || ownersOf(readable) >= 2
}

export function toNewsSources(sources: SourceText[]): NewsSource[] {
  return sources.map(({ headline: { outlet, url } }) => ({ name: outlet.name, url, isOfficial: outlet.isOfficial ?? false }))
}

function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((number) => number.replace(/,/g, ""))
}

function unknownNumbers(article: string, sources: SourceText[], now: Date): string[] {
  const known = new Set(sources.flatMap(({ headline, text }) => numbersIn(`${headline.title} ${headline.summary} ${text}`)))
  known.add(String(now.getFullYear()))
  return [...new Set(numbersIn(article))].filter((number) => Number(number) > SMALL_NUMBER && !known.has(number))
}

/** What is wrong with a draft, in words that the writer can act on. */
export function problemsOf(draft: Draft, sources: SourceText[], now: Date): string[] {
  const article = textOf(draft)
  const words = article.split(/\s+/).length
  const copiedFrom = sources.filter(({ text }) => copiedRatio(article, text) > MAX_COPIED)
  const unknown = unknownNumbers(article, sources, now)
  return [
    ...(words < MIN_WORDS ? [`The article has ${words} words. Write at least ${MIN_WORDS}, or explain more from the sources`] : []),
    ...(words > MAX_WORDS ? [`The article has ${words} words. Write at most ${MAX_WORDS}`] : []),
    ...copiedFrom.map(({ headline }) => `Too many phrases are the same as in the report of ${headline.outlet.name}. Use your own words`),
    ...(unknown.length ? [`These numbers are in no source: ${unknown.join(", ")}`] : []),
  ]
}
