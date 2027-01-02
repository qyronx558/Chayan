import { load, type CheerioAPI } from "cheerio"
import type { AnyNode, Text } from "domhandler"

/** A word or phrase, and the page that explains it. */
export interface LinkTerm {
  /** The term and its other spellings. */
  names: string[]
  meaning: string
  href: string
  title: string
}

export const MAX_TERM_LINKS = 8

const SKIPPED_ELEMENTS = "a, h1, h2, h3, h4, h5, h6, table, code, pre, button, figcaption, script, style"

const hasInnerCapital = (word: string) => /\p{Lu}/u.test(word.slice(1))

/** Two spellings are the same when these match: "Repo Rate" is "repo rate", but "da" is not "DA". */
function keyOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => (hasInnerCapital(word) ? word : word.toLowerCase()))
    .join(" ")
}

const escapeForRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

/** Finds whole names only, and the longest one where several start at the same place. */
function patternFor(names: string[]): RegExp {
  const longestFirst = [...names].sort((a, b) => b.length - a.length)
  const choices = longestFirst.map((name) => name.split(/\s+/).map(escapeForRegex).join("\\s+"))
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${choices.join("|")})(?![\\p{L}\\p{N}])`, "giu")
}

function linkTo({ href, title, meaning }: LinkTerm, text: string): string {
  return `<a href="${escapeHtml(href)}" data-term-title="${escapeHtml(title)}" data-term-meaning="${escapeHtml(meaning)}">${escapeHtml(text)}</a>`
}

function indexTerms(terms: LinkTerm[]) {
  return {
    byKey: new Map(terms.flatMap((term) => term.names.map((name) => [keyOf(name), term] as const))),
    pattern: patternFor(terms.flatMap((term) => term.names)),
  }
}

function linkText(text: string, { byKey, pattern }: ReturnType<typeof indexTerms>, linked: Set<string>): string {
  let html = ""
  let end = 0
  for (const match of text.matchAll(pattern)) {
    const term = byKey.get(keyOf(match[0]))
    if (!term || linked.has(term.href)) continue
    if (linked.size >= MAX_TERM_LINKS) break
    linked.add(term.href)
    html += escapeHtml(text.slice(end, match.index)) + linkTo(term, match[0])
    end = match.index + match[0].length
  }
  return html + escapeHtml(text.slice(end))
}

function textNodesOf($: CheerioAPI, nodes: AnyNode[]): Text[] {
  return nodes.flatMap((node) => {
    if (node.type === "text") return [node]
    if (node.type !== "tag" || $(node).is(SKIPPED_ELEMENTS)) return []
    return textNodesOf($, node.children)
  })
}

/** Links the first mention of each term. A page that the writer already linked is not linked again. */
export function linkTerms(html: string, terms: LinkTerm[]): string {
  if (!html || terms.length === 0) return html
  const $ = load(html, null, false)
  const writersLinks = new Set($("a[href]").toArray().map((link) => $(link).attr("href")))
  const unlinked = terms.filter(({ href }) => !writersLinks.has(href))
  if (unlinked.length === 0) return html

  const index = indexTerms(unlinked)
  const linked = new Set<string>()
  for (const node of textNodesOf($, $.root().contents().toArray())) {
    const before = linked.size
    const text = linkText(node.data, index, linked)
    if (linked.size > before) $(node).replaceWith(text)
  }
  return linked.size > 0 ? $.html() : html
}
