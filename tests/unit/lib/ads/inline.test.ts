import { describe, expect, it } from "vitest"
import { hasAdAfterRow, splitArticleForAd } from "@/lib/ads/inline"
import type { ListFrequency } from "@/lib/ads/settings"

const adRows = (count: number, frequency: ListFrequency = "normal") => Array.from({ length: count }, (_, i) => i).filter((i) => hasAdAfterRow(i, count, frequency)).map((i) => i + 1)

describe("hasAdAfterRow", () => {
  it("leaves short lists alone", () => {
    expect(adRows(0)).toEqual([])
    expect(adRows(6)).toEqual([])
  })

  it("spaces ads out and stops at the limit", () => {
    expect(adRows(20)).toEqual([6, 18])
    expect(adRows(500)).toEqual([6, 18, 30, 42])
    expect(adRows(500, "fewer")).toEqual([12, 36, 60, 84])
    expect(adRows(500, "more")).toEqual([6, 12, 18, 24])
  })
})

describe("splitArticleForAd", () => {
  const section = (n: number) => `<h2 id="s${n}">Part ${n}</h2><p>${"text ".repeat(20)}</p>`

  it("cuts before the middle heading and loses nothing", () => {
    const html = [1, 2, 3, 4].map(section).join("")
    const [start, rest] = splitArticleForAd(html)
    expect(rest?.startsWith('<h2 id="s3">')).toBe(true)
    expect(start + rest).toBe(html)
  })

  it("keeps a short article whole", () => {
    const html = section(1) + section(2)
    expect(splitArticleForAd(html)).toEqual([html, null])
  })

  it("never cuts inside a container", () => {
    const html = `<div>${[1, 2, 3, 4].map(section).join("")}</div>`
    expect(splitArticleForAd(html)).toEqual([html, null])
  })
})
