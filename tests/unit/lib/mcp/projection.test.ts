import { describe, expect, it } from "vitest"
import { fields, project } from "@/lib/mcp/projection"

describe("project", () => {
  it("returns only the listed fields, for each record of a list", () => {
    const rows = [{ id: "1", title: "Clerk", createdBy: { email: "a@b.co" }, addedLater: "x" }]
    expect(project({ data: rows, viewer: "me" }, { data: fields("id", "title") })).toEqual({ data: [{ id: "1", title: "Clerk" }] })
  })

  it("removes people from values that are passed on whole", () => {
    const run = { status: "ok", createdById: "u1", steps: [{ name: "scan", user: { name: "Asha" }, reviewerEmail: "a@b.co" }] }
    expect(project({ run }, { run: true })).toEqual({ run: { status: "ok", steps: [{ name: "scan" }] } })
  })

  it.each(["asha@example.com", "98765 43210", "my number 9876543210"])("hides contact details typed into a search: %s", (term) => {
    expect(project({ term }, { term: "typed-by-visitors" })).toEqual({ term: "[hidden]" })
  })

  it("keeps ordinary searches, empty lists and nulls", () => {
    const shape = { term: "typed-by-visitors", rows: fields("id"), row: fields("id") } as const
    expect(project({ term: "ssc cgl 2026", rows: [], row: null }, shape)).toEqual({ term: "ssc cgl 2026", rows: [], row: null })
  })
})
