import { beforeEach, expect, it, vi } from "vitest"

const { prismaMock, notifyUsers } = vi.hoisted(() => ({
  notifyUsers: vi.fn(),
  prismaMock: {
    blogPost: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    blogCategory: { findMany: vi.fn() },
    newsStory: { update: vi.fn() },
    agentAction: { create: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    $transaction: vi.fn(),
  },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/lib/notifications", () => ({ notifyUsers }))

import { countNewsToday, loadCoveredPosts, publishNews, updateNews, type NewsPost } from "@/lib/news/store"

const NOW = new Date("2027-01-02T20:00:00Z")
const run = { runId: "news:1", agent: "news-desk" }
const post: NewsPost = { title: "A new bridge opens in Patna", excerpt: "e", content: "<p>c</p>", tags: ["Patna", "Bridges"], topicSlug: "india", sources: [{ name: "a", url: "https://a.example/1", isOfficial: false }] }
const stored = (over: object) => ({ id: "p", title: "Bridge", excerpt: null, content: null, published: true, moderation: "APPROVED", news: { updatedAt: NOW, sources: [] }, ...over })

beforeEach(() => {
  vi.resetAllMocks()
  prismaMock.$transaction.mockImplementation((work: (tx: typeof prismaMock) => unknown) => work(prismaMock))
  prismaMock.blogCategory.findMany.mockResolvedValue([{ id: "t-news", slug: "news" }, { id: "t-india", slug: "india" }])
  prismaMock.blogPost.create.mockResolvedValue({ id: "p1" })
  prismaMock.blogPost.count.mockResolvedValue(0)
  prismaMock.agentAction.findMany.mockResolvedValue([])
})

it("publishes at once, can be undone and alerts nobody", async () => {
  expect(await publishNews(run, post, NOW)).toBe("a-new-bridge-opens-in-patna")
  expect(prismaMock.blogPost.create.mock.calls[0][0].data).toMatchObject({ published: true, moderation: "APPROVED", categoryId: "t-india", tags: "Patna, Bridges" })
  expect(prismaMock.agentAction.create.mock.calls[0][0].data).toMatchObject({ kind: "CREATE", entity: "BlogPost", entityId: "p1", runId: "news:1" })
  expect(notifyUsers).not.toHaveBeenCalled()
})

it("uses the News topic when the chosen one does not exist, and another address when the first is taken", async () => {
  prismaMock.blogPost.count.mockResolvedValue(1)
  expect(await publishNews(run, { ...post, topicSlug: "gossip" }, NOW)).toMatch(/^a-new-bridge-opens-in-patna-2027-01-03-/)
  expect(prismaMock.blogPost.create.mock.calls[0][0].data.categoryId).toBe("t-news")
})

it("keeps the title and the address when a story gets new facts", async () => {
  prismaMock.blogPost.findUnique.mockResolvedValue({ id: "p1", slug: "old-address" })
  expect(await updateNews(run, "p1", post, NOW)).toBe("old-address")
  expect(Object.keys(prismaMock.blogPost.update.mock.calls[0][0].data).sort()).toEqual(["content", "excerpt", "tags"])
  expect(prismaMock.newsStory.update.mock.calls[0][0].data).toMatchObject({ updatedAt: NOW, updates: { increment: 1 } })
})

it("only lets live news be updated, and remembers stories that were taken down", async () => {
  prismaMock.blogPost.findMany.mockResolvedValue([stored({ id: "live" }), stored({ id: "hidden", moderation: "REJECTED" }), stored({ id: "guide", news: null })])
  prismaMock.agentAction.findMany.mockResolvedValue([{ entityId: "gone", slug: "old-bridge-closes" }])
  const covered = await loadCoveredPosts(NOW)
  expect(covered.map(({ id, updatedAt }) => [id, updatedAt !== null])).toEqual([["live", true], ["hidden", false], ["guide", false], ["gone", false]])
  expect(covered[3].title).toBe("old bridge closes")
})

it("starts the day at midnight in India", async () => {
  await countNewsToday(NOW)
  expect(prismaMock.agentAction.count.mock.calls[0][0].where.createdAt.gte).toEqual(new Date("2027-01-02T18:30:00Z"))
})
