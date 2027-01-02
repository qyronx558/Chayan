import { beforeEach, expect, it, vi } from "vitest"

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    blogPost: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    blogCategory: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import { loadArticle, loadFrontPageSafely, loadReadNext, loadStoryPage, loadTaggedStories, searchStories, type Article } from "@/lib/quickx/stories"

const LIVE = { published: true, moderation: "APPROVED" }
const story = (id: string) => ({ id, title: `Story ${id}` })

beforeEach(() => {
  vi.resetAllMocks()
  prismaMock.blogPost.findMany.mockResolvedValue([])
  prismaMock.blogPost.count.mockResolvedValue(0)
  prismaMock.blogCategory.findMany.mockResolvedValue([])
})

it("never loads a draft or a post waiting for review", async () => {
  await loadStoryPage(1, { published: false, categoryId: "c1" })
  await searchStories("loan")
  await loadArticle("draft")
  await loadFrontPageSafely()
  const lists = prismaMock.blogPost.findMany.mock.calls.map(([query]) => query.where)
  expect(lists).toHaveLength(4)
  for (const where of lists) expect(where).toMatchObject(LIVE)
  expect(prismaMock.blogPost.findUnique.mock.calls[0][0].where).toMatchObject(LIVE)
})

it("skips the stories of earlier pages", async () => {
  prismaMock.blogPost.count.mockResolvedValue(50)
  const { pages } = await loadStoryPage(3)
  expect(pages).toBe(3)
  expect(prismaMock.blogPost.findMany.mock.calls[0][0]).toMatchObject({ skip: 48, take: 24 })
})

it("finds a tag of several words, and only whole tags", async () => {
  prismaMock.$queryRaw.mockResolvedValue([
    { id: "a", tags: "RBI, Repo Rate" },
    { id: "b", tags: "repo rate history" },
  ])
  prismaMock.blogPost.findMany.mockResolvedValue([story("a")])
  expect(await loadTaggedStories("repo-rate")).toEqual({ tag: "Repo Rate", stories: [story("a")] })
  expect(prismaMock.blogPost.findMany.mock.calls[0][0].where).toEqual({ id: { in: ["a"] } })
})

it("has no page for a tag that no story carries", async () => {
  prismaMock.$queryRaw.mockResolvedValue([])
  expect(await loadTaggedStories("unknown")).toBeNull()
})

it("does not repeat the newest stories in their topic's section", async () => {
  prismaMock.blogCategory.findMany.mockResolvedValue([{ id: "c1", name: "AI", slug: "ai", _count: { posts: 3 }, children: [] }])
  prismaMock.blogPost.findMany.mockImplementation(({ where }) => Promise.resolve(where.category ? [story("c")] : [story("a"), story("b")]))
  const { lead, latest, sections } = await loadFrontPageSafely()
  expect(lead).toEqual(story("a"))
  expect(latest).toEqual([story("b")])
  expect(sections).toHaveLength(1)
  const sectionQuery = prismaMock.blogPost.findMany.mock.calls.find(([query]) => query.where.category)
  expect(sectionQuery?.[0].where.id).toEqual({ notIn: ["a", "b"] })
})

it("fills up the end of an article from the topic above its subtopic", async () => {
  prismaMock.blogPost.findMany.mockResolvedValueOnce([story("near")]).mockResolvedValueOnce([story("wide")])
  const article = { id: "self", category: { id: "tools", parentId: "ai" } } as Article
  expect(await loadReadNext(article)).toEqual([story("near"), story("wide")])
  expect(prismaMock.blogPost.findMany.mock.calls[1][0]).toMatchObject({ take: 2, where: { ...LIVE, id: { notIn: ["self", "near"] } } })
})
