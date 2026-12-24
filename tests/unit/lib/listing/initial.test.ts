import { describe, expect, it } from "vitest"
import { archivePath, isListingKind } from "@/lib/listing/archive"
import { filterKey } from "@/lib/listing/initial"

describe("filterKey", () => {
  it("ignores unset filters and their order", () => {
    expect(filterKey({ sort: "latest", search: "", categoryId: undefined, isOpen: false, state: "bihar" })).toBe(filterKey({ state: "bihar", sort: "latest" }))
  })

  it("differs when any filter differs", () => {
    expect(filterKey({ sort: "latest" })).not.toBe(filterKey({ sort: "latest", search: "SSC" }))
  })

  it("survives special characters", () => {
    expect(new URLSearchParams(filterKey({ search: "a&b=c" })).get("search")).toBe("a&b=c")
  })
})

describe("archive addresses", () => {
  it("accepts only real lists", () => {
    expect(isListingKind("jobs")).toBe(true)
    expect(isListingKind("toString")).toBe(false)
    expect(archivePath("results", 2)).toBe("/all/results/2")
  })
})
