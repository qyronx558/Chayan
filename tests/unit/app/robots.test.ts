import { describe, expect, it, vi } from "vitest"

const { count, findUnique } = vi.hoisted(() => ({ count: vi.fn(), findUnique: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { privateJob: { count }, seoSettings: { findUnique } } }))

import robots from "@/app/robots"

describe("robots.txt", () => {
  it("blocks every crawler on local and dev", async () => {
    for (const env of ["local", "dev"]) {
      vi.stubEnv("NEXT_PUBLIC_APP_ENV", env)
      expect(await robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } })
    }
    expect(count).not.toHaveBeenCalled()
  })

  it("allows indexing on production, except private areas, and lists the private-job sitemaps", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://site.test/")
    count.mockResolvedValue(85_000)
    const r = await robots()
    expect(r.rules).toEqual([
      expect.objectContaining({ userAgent: "*", allow: expect.arrayContaining(["/", "/api/jobs?"]), disallow: expect.arrayContaining(["/api/", "/browse", "/search"]) }),
      { userAgent: "Mediapartners-Google", allow: "/" },
      expect.objectContaining({ userAgent: expect.arrayContaining(["AhrefsBot", "SemrushBot"]), disallow: "/" }),
    ])
    expect(r.sitemap).toEqual([
      "https://site.test/sitemap.xml",
      "https://site.test/news-sitemap.xml",
      "https://site.test/sitemaps/private-jobs/sitemap/0.xml",
      "https://site.test/sitemaps/private-jobs/sitemap/1.xml",
      "https://site.test/sitemaps/private-jobs/sitemap/2.xml",
    ])
  })

  it("still lists one private-job sitemap when the database is unreachable", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://site.test")
    count.mockRejectedValue(new Error("db down"))
    const r = await robots()
    expect(r.sitemap).toEqual(["https://site.test/sitemap.xml", "https://site.test/news-sitemap.xml", "https://site.test/sitemaps/private-jobs/sitemap/0.xml"])
  })

  it("adds a block rule for AI crawlers switched off in Admin → SEO", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://site.test")
    count.mockResolvedValue(10)
    findUnique.mockResolvedValue({ aiBots: { GPTBot: false, CCBot: false, "OAI-SearchBot": true }, templates: null, competitors: [] })
    const r = await robots()
    expect(r.rules).toEqual(expect.arrayContaining([{ userAgent: ["GPTBot", "CCBot"], disallow: "/" }]))
  })

  it("keeps the normal rules when the SEO settings cannot be read", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production")
    count.mockResolvedValue(10)
    findUnique.mockRejectedValue(Object.assign(new Error("missing"), { code: "P2021" }))
    const r = await robots()
    expect(Array.isArray(r.rules) && r.rules.length).toBe(3)
  })
})
