import { describe, expect, it, vi } from "vitest"
import { z } from "zod"

vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => null) }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))

import { AREAS, OPERATIONS } from "@/lib/mcp/catalog"
import { isPersonalField, project, type Shape } from "@/lib/mcp/projection"

const PERSON = "asha.person@example.com"
const PERSONAL = { createdBy: { name: PERSON, email: PERSON }, user: PERSON, reviewedById: PERSON, applicationEmail: PERSON, phone: PERSON, notListed: PERSON }

/** A response with every allowed field filled in, and personal details hidden at every level. */
function poisoned(shape: Shape): unknown {
  if (shape === true) return [{ ok: 1, createdBy: { email: PERSON }, userId: PERSON, contactPhone: PERSON }]
  if (shape === "typed-by-visitors") return PERSON
  return { ...PERSONAL, ...Object.fromEntries(Object.entries(shape).map(([field, child]) => [field, poisoned(child)])) }
}

const fieldsOf = (shape: Shape): string[] => (typeof shape === "object" ? Object.entries(shape).flatMap(([field, child]) => [field, ...fieldsOf(child)]) : [])

describe("what Claude can reach", () => {
  it("covers content areas only", () => {
    expect([...AREAS].sort()).toEqual([
      "admissions", "admit_cards", "ads", "analytics", "answer_keys", "blog", "blog_terms", "categories", "cleanup", "content_bot", "dashboard", "departments",
      "districts", "featured", "gov_jobs", "job_feeds", "notifications", "private_jobs", "results", "review_queue", "seo", "seo_autopilot", "states", "syllabus",
    ])
  })

  it("has unique names", () => {
    expect(new Set(OPERATIONS.map(({ name }) => name)).size).toBe(OPERATIONS.length)
  })

  it.each(OPERATIONS.filter(({ name }) => /delete|cleanup\.(run|update)|reset/.test(name)).map(({ name, kind }) => [name, kind]))("treats %s as deleting", (_name, kind) => {
    expect(kind).toBe("delete")
  })

  it.each(OPERATIONS.map((operation) => [operation.name, operation] as const))("%s never returns personal details", (_name, { output }) => {
    expect(fieldsOf(output).filter(isPersonalField)).toEqual([])
    expect(JSON.stringify(project(poisoned(output), output))).not.toContain(PERSON)
  })

  it.each(OPERATIONS.map((operation) => [operation.name, operation] as const))("%s describes its input", (_name, { input }) => {
    expect(() => z.toJSONSchema(input, { io: "input", unrepresentable: "any" })).not.toThrow()
  })

  it("never accepts free-form data in a bulk change", () => {
    const bulk = OPERATIONS.find(({ name }) => name === "gov_jobs.bulk_update")!
    expect(bulk.input.safeParse({ ids: ["a"], action: "publish" }).success).toBe(true)
    expect(bulk.input.safeParse({ ids: ["a"], action: "publish", data: { createdById: "x" } }).success).toBe(false)
    expect(bulk.input.safeParse({ ids: ["a"], action: "delete" }).success).toBe(false)
  })

  it.each([
    ["seo.update_page", { entityType: "JOB", entityId: "a", changes: { canonical: "https://evil.example" } }],
    ["seo.update_settings", { reportEmail: "evil@example.com" }],
    ["seo.set_redirect", { fromPath: "/jobs", toPath: "https://evil.example" }],
    ["seo.set_redirect", { fromPath: "/jobs", toPath: "//evil.example" }],
    ["ads.update", { units: [{ src: "https://evil.example/x.js" }] }],
    ["gov_jobs.get", { id: "../users/me" }],
  ])("refuses a hijack through %s", (name, input) => {
    expect(OPERATIONS.find((operation) => operation.name === name)!.input.safeParse(input).success).toBe(false)
  })
})
