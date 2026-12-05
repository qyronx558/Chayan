import { describe, expect, it } from "vitest"
import { renderTemplate, resolveMeta } from "@/lib/seo/templates"
import type { TemplateVars } from "@/lib/seo/types"

const vars: TemplateVars = { title: "SSC CGL 2026", organization: "Staff Selection Commission", year: "2026", lastDate: "31 Dec 2026", vacancies: "14582", type: "Gov job", site: "ChayanJobs" }

describe("renderTemplate", () => {
  it("fills tokens", () => {
    expect(renderTemplate("{title} – {vacancies} Posts, Last Date {lastDate}", vars, 100)).toBe("SSC CGL 2026 – 14582 Posts, Last Date 31 Dec 2026")
  })
  it("drops clauses whose token is empty", () => {
    expect(renderTemplate("{title} – {vacancies} Posts, Last Date {lastDate}", { ...vars, vacancies: null }, 100)).toBe("SSC CGL 2026, Last Date 31 Dec 2026")
    expect(renderTemplate("{title} – {vacancies} Posts", { ...vars, vacancies: "" }, 100)).toBe("SSC CGL 2026")
  })
  it("clips to the max length on a word boundary", () => {
    const out = renderTemplate("{title} {organization} {organization}", vars, 40)
    expect(out.length).toBeLessThanOrEqual(40)
    expect(out.endsWith("…")).toBe(true)
  })
})

describe("resolveMeta", () => {
  const fallback = { title: "Page title", description: "Page description" }
  it("override beats template beats page", () => {
    const templates = { JOB: { title: "{title} Apply", description: "{title} desc", enabled: true } }
    expect(resolveMeta("JOB", vars, { metaTitle: "Mine" }, templates, fallback)).toMatchObject({ title: "Mine", titleSource: "override", description: "SSC CGL 2026 desc", descriptionSource: "template" })
    expect(resolveMeta("JOB", vars, null, {}, fallback)).toMatchObject({ title: "Page title", titleSource: "page", descriptionSource: "page" })
  })
  it("ignores disabled templates", () => {
    expect(resolveMeta("JOB", vars, null, { JOB: { title: "{title} X", enabled: false } }, fallback).title).toBe("Page title")
  })
})
