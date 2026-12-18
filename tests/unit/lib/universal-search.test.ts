import { describe, expect, it } from "vitest"
import { mapSearchApiToItems } from "@/lib/universal-search"

describe("mapSearchApiToItems", () => {
  it("returns nothing for an empty or malformed response", () => {
    expect(mapSearchApiToItems(null)).toEqual([])
    expect(mapSearchApiToItems({})).toEqual([])
    expect(mapSearchApiToItems({ data: { jobs: "oops" } })).toEqual([])
  })

  it("maps every section in order with its own subtitle", () => {
    const row = (id: number, extra = {}) => ({ id, title: `T${id}`, slug: `s${id}`, ...extra })
    const items = mapSearchApiToItems({
      data: {
        blogs: [row(6, { category: { name: "Tips" } })],
        jobs: [row(1, { department: { name: "SSC" } })],
        privateJobs: [row(2, { company: { name: "Acme" } })],
        results: [row(3, { department: null })],
        admitCards: [row(4)],
        answerKeys: [row(5, { department: { name: "UPSC" } })],
      },
    })
    expect(items.map((i) => [i.type, i.id, i.subtitle])).toEqual([
      ["job", "1", "SSC"],
      ["private_job", "2", "Acme"],
      ["result", "3", undefined],
      ["admit_card", "4", undefined],
      ["answer_key", "5", "UPSC"],
      ["blog", "6", "Tips"],
    ])
    expect(items[0]).toMatchObject({ title: "T1", slug: "s1" })
  })
})
