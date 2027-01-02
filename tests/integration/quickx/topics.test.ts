import { beforeEach, describe, expect, it, vi } from "vitest"

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { blogCategory: { findMany: vi.fn(), findUnique: vi.fn() } },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import { loadMenuTopics, loadTopic, topicTrail } from "@/lib/quickx/topics"

const topic = (slug: string, posts: number, children: unknown[] = []) => ({ id: slug, slug, name: slug, _count: { posts }, children })

beforeEach(() => vi.resetAllMocks())

describe("the menu", () => {
  it("puts News first and leaves out topics without stories", async () => {
    prismaMock.blogCategory.findMany.mockResolvedValue([topic("ai", 1), topic("empty", 0), topic("news", 0, [topic("india", 1)])])
    expect((await loadMenuTopics()).map(({ slug }) => slug)).toEqual(["news", "ai"])
  })

  it("names a subtopic once it has 3 stories", async () => {
    prismaMock.blogCategory.findMany.mockResolvedValue([topic("ai", 0, [topic("two", 2), topic("three", 3)])])
    const [ai] = await loadMenuTopics()
    expect(ai.subtopics.map(({ slug }) => slug)).toEqual(["three"])
  })

  it("keeps a page standing when it cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    prismaMock.blogCategory.findMany.mockRejectedValue(new Error("down"))
    expect(await loadMenuTopics()).toEqual([])
  })
})

it("has no page for an unknown topic", async () => {
  prismaMock.blogCategory.findUnique.mockResolvedValue(null)
  expect(await loadTopic("unknown")).toBeNull()
})

it("leads from the main topic to the subtopic", () => {
  const ai = { slug: "ai", name: "AI" }
  expect(topicTrail({ slug: "tools", name: "Tools", parent: ai })).toEqual([
    { label: "AI", href: "/blog/topic/ai" },
    { label: "Tools", href: "/blog/topic/ai/tools" },
  ])
  expect(topicTrail(null)).toEqual([])
})
