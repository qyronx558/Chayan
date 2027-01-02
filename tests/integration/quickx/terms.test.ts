import { beforeEach, expect, it, vi } from "vitest"

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { blogTerm: { findMany: vi.fn() }, blogPost: { findMany: vi.fn() }, $queryRaw: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import type { Article } from "@/lib/quickx/stories"
import { linkArticleTerms, loadMentions } from "@/lib/quickx/terms"

const post = (slug: string, published = true) => ({ slug, title: slug, published, moderation: "APPROVED" })
const row = (term: string, target: object) => ({ term, aliases: [], meaning: "m", post: null, topic: null, ...target })

beforeEach(() => vi.resetAllMocks())

it("does not link an article to itself", async () => {
  prismaMock.blogTerm.findMany.mockResolvedValue([row("Gratuity", { post: post("gratuity") })])
  expect(await linkArticleTerms("<p>Gratuity</p>", "gratuity")).toBe("<p>Gratuity</p>")
  expect(await linkArticleTerms("<p>Gratuity</p>", "other")).toContain('href="/blog/gratuity"')
})

it("leads to the topic while the article is not public, and nowhere without one", async () => {
  const topic = { slug: "tax", name: "Tax", parent: { slug: "money" } }
  prismaMock.blogTerm.findMany.mockResolvedValue([row("ITR", { post: post("itr", false), topic }), row("Gratuity", { post: post("draft", false) })])
  const html = await linkArticleTerms("<p>ITR and gratuity</p>", "other")
  expect(html).toContain('href="/blog/topic/money/tax"')
  expect(html).not.toContain("draft")
})

it("lists only the articles whose text links here", async () => {
  prismaMock.blogTerm.findMany.mockResolvedValue([row("Gratuity", { post: post("gratuity") })])
  prismaMock.$queryRaw.mockResolvedValue([
    { id: "a", slug: "a", content: "<p>Your gratuity is due</p>" },
    { id: "b", slug: "b", content: "<h2>Gratuity</h2><p>Only in a heading</p>" },
    { id: "c", slug: "c", content: '<p><a href="/blog/gratuity">Read this</a></p>' },
  ])
  await loadMentions({ id: "self", slug: "gratuity" } as Article)
  expect(prismaMock.blogPost.findMany.mock.calls[0][0].where).toMatchObject({ published: true, id: { in: ["a", "c"] } })
})
