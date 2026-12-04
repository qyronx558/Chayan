import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * End-to-end check of the SEO admin API against a real, THROWAWAY Postgres.
 * Skipped unless SEO_TEST_DATABASE_URL is set. Never point it at production:
 *   SEO_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/seotest npx prisma migrate deploy
 *   npx tsx scripts/seo/seed-test.ts && npx tsx scripts/seo/run.ts --tasks full-scan,traffic
 *   npx vitest run tests/integration/seo-local
 */
// tests/setup.ts copies it into DATABASE_URL before any module loads.
const DB = process.env.SEO_TEST_DATABASE_URL

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

import { prisma } from "@/lib/prisma"
import * as overview from "@/app/api/admin/seo/overview/route"
import * as pages from "@/app/api/admin/seo/pages/route"
import * as page from "@/app/api/admin/seo/pages/[type]/[id]/route"
import * as bulk from "@/app/api/admin/seo/bulk/route"
import * as viral from "@/app/api/admin/seo/viral/route"
import * as ai from "@/app/api/admin/seo/ai/route"
import * as search from "@/app/api/admin/seo/search/route"
import * as content from "@/app/api/admin/seo/content/route"
import * as link from "@/app/api/admin/seo/link/route"
import * as redirects from "@/app/api/admin/seo/redirects/route"
import * as settings from "@/app/api/admin/seo/settings/route"
import * as keywords from "@/app/api/admin/seo/keywords/route"
import * as run from "@/app/api/admin/seo/run/route"
import * as revert from "@/app/api/admin/seo/revert/route"
import * as promote from "@/app/api/admin/seo/promote/route"
import * as cron from "@/app/api/cron/seo/route"

const req = (url: string, method = "GET", body?: unknown) =>
  Object.assign(new Request(`http://local${url}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), { nextUrl: new URL(`http://local${url}`) }) as never
const json = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, any> })
const ctx = (type: string, id: string) => ({ params: Promise.resolve({ type, id }) })

let jobId = ""
let userId = ""
beforeAll(async () => {
  if (!DB) return
  const [{ addr }] = await prisma.$queryRawUnsafe<{ addr: string | null }[]>("SELECT host(inet_server_addr()) AS addr")
  if (addr && !["127.0.0.1", "::1"].includes(addr)) throw new Error(`Refusing to run: connected to ${addr}, not a local database`)
  const u = await prisma.user.upsert({ where: { email: "seo-admin@test.local" }, create: { email: "seo-admin@test.local", name: "SEO Admin", role: "SUPER_ADMIN" }, update: {} })
  userId = u.id
  jobId = (await prisma.job.findUniqueOrThrow({ where: { slug: "ssc-cgl-2026" } })).id
  // Start from a clean slate so the suite can be re-run on the same database.
  await prisma.log.deleteMany({ where: { entity: { startsWith: "Seo" } } })
  await prisma.seoRedirect.deleteMany({ where: { fromPath: { in: ["/apply/a", "/apply/b", "/apply/c"] } } })
  await prisma.seoKeyword.deleteMany({})
  await prisma.featuredItem.deleteMany({ where: { linkUrl: "/apply/ssc-cgl-2026" } })
  await prisma.result.updateMany({ where: { slug: "ssc-cgl-2026-result" }, data: { jobId: null } })
  await prisma.seoPage.updateMany({ data: { metaTitle: null, metaDescription: null, tldr: null, overriddenAt: null, noindex: false } })
})

// restoreMocks in vitest.config resets implementations before every test
beforeEach(() => void auth.mockResolvedValue({ user: { id: userId, role: "SUPER_ADMIN", email: "seo-admin@test.local" } }))

describe.skipIf(!DB)("SEO admin API on a real database", () => {
  it("overview", async () => {
    const r = await json(await overview.GET())
    expect(r.status).toBe(200)
    expect(r.body.migrated).toBe(true)
    expect(r.body.overview.pages).toBeGreaterThan(0)
  })

  it("inventory filters and sorts", async () => {
    const all = await json(await pages.GET(req("/api/admin/seo/pages?sort=velocity")))
    expect(all.body.rows[0].path).toBe("/apply/ssc-cgl-2026")
    const byIssue = await json(await pages.GET(req("/api/admin/seo/pages?issue=thin_content&live=all")))
    expect(byIssue.body.rows.map((r: { path: string }) => r.path)).toEqual(["/apply/old-clerk-job"])
    const crit = await json(await pages.GET(req("/api/admin/seo/pages?severity=critical&type=JOB")))
    expect(crit.body.total).toBe(1)
  })

  it("edits, logs, reverts and resets a page", async () => {
    const got = await json(await page.GET(req(""), ctx("JOB", jobId)))
    expect(got.body.doc.path).toBe("/apply/ssc-cgl-2026")
    const saved = await json(
      await page.PATCH(
        req("", "PATCH", { metaTitle: "SSC CGL 2026: 14582 Posts, Apply Online", tldr: "SSC CGL 2026 has 14582 vacancies for graduates. Apply online on the official website before the last date shown on this page.", faq: [{ q: "How many posts?", a: "14582 posts." }] }),
        ctx("JOB", jobId)
      )
    )
    expect(saved.status).toBe(200)
    expect(saved.body.audit.issues.map((i: { rule: string }) => i.rule)).not.toContain("ai_no_faq")
    const row = await prisma.seoPage.findUniqueOrThrow({ where: { entityType_entityId: { entityType: "JOB", entityId: jobId } } })
    expect(row.overriddenAt).not.toBeNull()
    expect(row.metaTitle).toContain("14582")
    const second = await json(await page.PATCH(req("", "PATCH", { metaTitle: "Changed title for SSC CGL 2026 recruitment" }), ctx("JOB", jobId)))
    expect(second.status).toBe(200)
    const hist = await json(await page.GET(req(""), ctx("JOB", jobId)))
    expect(hist.body.history.length).toBe(2)
    const rev = await json(await revert.POST(req("", "POST", { logId: hist.body.history[0].id })))
    expect(rev.status).toBe(200)
    expect((await prisma.seoPage.findUniqueOrThrow({ where: { id: row.id } })).metaTitle).toBe("SSC CGL 2026: 14582 Posts, Apply Online")
    const bad = await json(await page.PATCH(req("", "PATCH", { canonical: "not a url" }), ctx("JOB", jobId)))
    expect(bad.status).toBe(400)
    const missing = await json(await page.GET(req(""), ctx("JOB", "nope")))
    expect(missing.status).toBe(404)
  })

  it("bulk noindex / index / refresh", async () => {
    const res = await prisma.result.findFirstOrThrow({ where: { slug: "ssc-cgl-2026-result" } })
    const items = [{ entityType: "RESULT", entityId: res.id }]
    expect((await json(await bulk.POST(req("", "POST", { action: "noindex", items })))).body.done).toBe(1)
    expect((await prisma.seoPage.findFirstOrThrow({ where: { entityId: res.id } })).noindex).toBe(true)
    await bulk.POST(req("", "POST", { action: "index", items }))
    expect((await prisma.seoPage.findFirstOrThrow({ where: { entityId: res.id } })).noindex).toBe(false)
    const refreshed = await json(await bulk.POST(req("", "POST", { action: "refresh", items })))
    expect(refreshed.body.refreshed).toBe(1)
    const reset = await json(await bulk.POST(req("", "POST", { action: "reset", items })))
    expect(reset.body.done).toBe(1)
    expect((await json(await bulk.POST(req("", "POST", { action: "explode", items })))).status).toBe(400)
  })

  it("viral, ai, search, content tabs load", async () => {
    const v = await json(await viral.GET(req("/api/admin/seo/viral?hours=6")))
    expect(v.body.radar[0]).toMatchObject({ path: "/apply/ssc-cgl-2026", breakout: true })
    const a = await json(await ai.GET(req("/api/admin/seo/ai?days=28")))
    expect(a.body.traffic.engines[0].engine).toBe("ChatGPT")
    expect(a.body.crawlers.find((c: { name: string }) => c.name === "GPTBot")).toBeDefined()
    const s = await json(await search.GET())
    expect(s.status).toBe(200)
    expect(s.body.vitals.length).toBeGreaterThan(0)
    const c = await json(await content.GET())
    expect(c.body.expired.map((e: { path: string }) => e.path)).toContain("/apply/old-clerk-job")
  })

  it("links a result to its job", async () => {
    const res = await prisma.result.findFirstOrThrow({ where: { slug: "ssc-cgl-2026-result" } })
    const r = await json(await link.POST(req("", "POST", { kind: "RESULT", id: res.id, jobId })))
    expect(r.status).toBe(200)
    expect((await prisma.result.findUniqueOrThrow({ where: { id: res.id } })).jobId).toBe(jobId)
  })

  it("redirects: create, prevent chains and loops, delete", async () => {
    expect((await redirects.POST(req("", "POST", { fromPath: "/apply/a", toPath: "/apply/a" }))).status).toBe(400)
    expect((await redirects.POST(req("", "POST", { fromPath: "/admin/x", toPath: "/" }))).status).toBe(400)
    await redirects.POST(req("", "POST", { fromPath: "/apply/b", toPath: "/apply/c" }))
    await redirects.POST(req("", "POST", { fromPath: "/apply/a", toPath: "/apply/b" }))
    const a = await prisma.seoRedirect.findUniqueOrThrow({ where: { fromPath: "/apply/a" } })
    expect(a.toPath).toBe("/apply/c")
    await redirects.POST(req("", "POST", { fromPath: "https://x.com/apply/c/", toPath: "/apply/d" }))
    expect((await prisma.seoRedirect.findUniqueOrThrow({ where: { fromPath: "/apply/b" } })).toPath).toBe("/apply/d")
    const list = await json(await redirects.GET())
    expect(list.body.active.length).toBeGreaterThanOrEqual(3)
    expect((await redirects.DELETE(req(`/api/admin/seo/redirects?id=${a.id}`, "DELETE"))).status).toBe(200)
  })

  it("settings and keywords", async () => {
    const bad = await json(await settings.PATCH(req("", "PATCH", { qualityGateMinScore: 500 })))
    expect(bad.status).toBe(400)
    const ok = await json(await settings.PATCH(req("", "PATCH", { templates: { RESULT: { title: "{title} – Check Result {year}", enabled: true } }, competitors: ["sarkariresult.com"] })))
    expect(ok.body.settings.templates.RESULT.enabled).toBe(true)
    const k = await json(await keywords.POST(req("", "POST", { keywords: ["SSC CGL 2026", "ssc cgl 2026", "rrb ntpc"], cluster: "SSC" })))
    expect(k.body.added).toBe(2)
    const list = await json(await keywords.GET())
    expect(list.body.keywords.length).toBe(2)
    await keywords.DELETE(req(`/api/admin/seo/keywords?id=${list.body.keywords[0].id}`, "DELETE"))
    expect((await json(await keywords.GET())).body.keywords.length).toBe(1)
  })

  it("run now and promote", async () => {
    const r = await json(await run.POST(req("", "POST", { tasks: ["scan", "traffic", "ping"] })))
    expect(r.body.success).toBe(true)
    // template enabled above → result titles now come from it
    const res = await prisma.seoPage.findFirstOrThrow({ where: { path: "/result/ssc-cgl-2025-result" } })
    expect(res).toBeDefined()
    const p = await json(await promote.POST(req("", "POST", { entityType: "JOB", entityId: jobId, feature: true, pin: true, days: 2 })))
    expect(p.status).toBe(200)
    expect(await prisma.featuredItem.count({ where: { linkUrl: "/apply/ssc-cgl-2026", isPinned: true } })).toBe(1)
    await promote.POST(req("", "POST", { entityType: "JOB", entityId: jobId, feature: true, pin: false, days: 2 }))
    expect(await prisma.featuredItem.count({ where: { linkUrl: "/apply/ssc-cgl-2026" } })).toBe(1)
  })

  it("cron route needs the secret and runs tiers", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret")
    expect((await cron.GET(req("/api/cron/seo?tasks=frequent"))).status).toBe(401)
    const ok = await cron.GET(Object.assign(new Request("http://local/api/cron/seo?tasks=traffic", { headers: { authorization: "Bearer s3cret" } }), { nextUrl: new URL("http://local/api/cron/seo?tasks=traffic") }) as never)
    expect(ok.status).toBe(200)
  })
})

describe.skipIf(!DB)("Connections and schedule from the panel", () => {
  it("saves keys encrypted, reports status without values, tests and removes", async () => {
    vi.stubEnv("CRON_SECRET", "local-cron-secret")
    const conn = await import("@/app/api/admin/seo/connections/route")
    const save = await json(await conn.POST(req("", "POST", { group: "openai", values: { OPENAI_API_KEY: "sk-local-test-1234" } })))
    expect(save.status).toBe(200)
    expect(save.body.test).toHaveProperty("ok") // hits the real API with a fake key → ok:false with OpenAI's message
    const raw = await prisma.seoSettings.findUniqueOrThrow({ where: { id: "default" } })
    expect(JSON.stringify(raw.credentials)).not.toContain("sk-local-test")
    const status = await json(await conn.GET())
    const openai = status.body.groups.find((g: { id: string }) => g.id === "openai")
    expect(openai.fields[0]).toMatchObject({ set: true, source: "panel", preview: "••••1234" })
    expect(JSON.stringify(status.body)).not.toContain("sk-local-test")
    expect((await conn.POST(req("", "POST", { group: "gsc", serviceAccountJson: "nope" }))).status).toBe(400)
    expect((await conn.POST(req("", "POST", { group: "hack", values: {} }))).status).toBe(400)
    expect((await conn.DELETE(req("/api/admin/seo/connections?group=openai", "DELETE"))).status).toBe(200)
    const after = await json(await conn.GET())
    expect(after.body.groups.find((g: { id: string }) => g.id === "openai").fields[0].source).not.toBe("panel")
  })

  it("schedule switch is saved", async () => {
    const off = await json(await settings.PATCH(req("", "PATCH", { scheduleEnabled: false })))
    expect(off.body.settings.scheduleEnabled).toBe(false)
    const on = await json(await settings.PATCH(req("", "PATCH", { scheduleEnabled: true })))
    expect(on.body.settings.scheduleEnabled).toBe(true)
  })
})
