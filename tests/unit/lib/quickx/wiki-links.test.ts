import { describe, expect, it } from "vitest"
import { linkTerms, MAX_TERM_LINKS, type LinkTerm } from "@/lib/quickx/wiki-links"

const term = (slug: string, ...names: string[]): LinkTerm => ({ names, meaning: `About ${slug}`, href: `/blog/${slug}`, title: slug })
const REPO = term("repo", "Repo rate", "RBI repo rate")
const DA = term("da", "Dearness allowance", "DA")

/** Shows each link as [text](address). */
const show = (html: string) => html.replace(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g, "[$2]($1)")
const link = (html: string, terms = [REPO, DA]) => show(linkTerms(html, terms))

describe("linkTerms", () => {
  it("links only the first mention, whichever spelling comes first", () => {
    expect(link("<p>The DA rose. Dearness allowance and DA again.</p>")).toBe("<p>The [DA](/blog/da) rose. Dearness allowance and DA again.</p>")
  })

  it("takes the longest spelling and keeps the writer's letters", () => {
    expect(link("<p>The RBI Repo  Rate is up</p>")).toBe("<p>The [RBI Repo  Rate](/blog/repo) is up</p>")
  })

  it("links whole words only, and short forms only in capitals", () => {
    const text = "<p>DATA, CANADA, da and repo rates</p>"
    expect(link(text)).toBe(text)
  })

  it.each(["h2", "a", "code", "pre", "table", "figcaption"])("leaves <%s> alone", (tag) => {
    const html = tag === "table" ? "<table><tbody><tr><td>DA</td></tr></tbody></table>" : `<${tag}>DA</${tag}>`
    expect(link(html)).toBe(html)
    expect(link(`${html}<p>DA</p>`)).toBe(`${html}<p>[DA](/blog/da)</p>`)
  })

  it("does not repeat a link that the writer made", () => {
    const html = '<p>See <a href="/blog/da">this guide</a> on DA.</p>'
    expect(linkTerms(html, [DA])).toBe(html)
  })

  it("stops at the limit", () => {
    const terms = Array.from({ length: MAX_TERM_LINKS + 2 }, (_, index) => term(`t${index}`, `Term${index}x`))
    const html = `<p>${terms.map(({ names }) => names[0]).join(" ")}</p>`
    expect(linkTerms(html, terms).match(/<a /g)).toHaveLength(MAX_TERM_LINKS)
  })

  it("keeps entities and special characters safe", () => {
    const quoted = { ...DA, meaning: 'Pay "extra" & more' }
    expect(linkTerms("<p>1 &lt; 2 &amp; DA</p>", [quoted])).toBe(
      '<p>1 &lt; 2 &amp; <a href="/blog/da" data-term-title="da" data-term-meaning="Pay &quot;extra&quot; &amp; more">DA</a></p>'
    )
  })

  it("returns the text unchanged when there is nothing to link", () => {
    expect(linkTerms("<p>Nothing<br>here</p>", [DA])).toBe("<p>Nothing<br>here</p>")
    expect(linkTerms("<p>DA</p>", [])).toBe("<p>DA</p>")
    expect(linkTerms("", [DA])).toBe("")
  })
})
