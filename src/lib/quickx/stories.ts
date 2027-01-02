import { cache } from "react"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { tagSlug } from "./brand"
import { pageCount, STORIES_PER_PAGE } from "./paging"
import { inTopic, loadTopics, type MenuTopic } from "./topics"
import { LIVE_STORY } from "./live-story"

const STORY_FIELDS = {
  id: true,
  title: true,
  slug: true,
  excerpt: true,
  image: true,
  createdAt: true,
  category: { select: { name: true, slug: true, parent: { select: { slug: true } } } },
} as const satisfies Prisma.BlogPostSelect

export type Story = Prisma.BlogPostGetPayload<{ select: typeof STORY_FIELDS }>

export interface StoryPage {
  stories: Story[]
  total: number
  pages: number
}

const NEWEST_FIRST: Prisma.BlogPostOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }]

export async function loadStoryPage(page: number, filter: Prisma.BlogPostWhereInput = {}): Promise<StoryPage> {
  const where = { ...filter, ...LIVE_STORY }
  const [stories, total] = await Promise.all([
    prisma.blogPost.findMany({ where, select: STORY_FIELDS, orderBy: NEWEST_FIRST, take: STORIES_PER_PAGE, skip: (page - 1) * STORIES_PER_PAGE }),
    prisma.blogPost.count({ where }),
  ])
  return { stories, total, pages: pageCount(total) }
}

export function searchStories(query: string): Promise<StoryPage> {
  const contains = { contains: query, mode: "insensitive" } as const
  return loadStoryPage(1, { OR: [{ title: contains }, { excerpt: contains }, { tags: contains }] })
}

/** The address holds "repo-rate-6-percent" where the article holds "Repo rate 6 percent". */
export const loadTaggedStories = cache(async (slug: string): Promise<{ tag: string; stories: Story[] } | null> => {
  const loosePattern = slug.replace(/[%_\\]/g, "\\$&").replace(/-/g, "_")
  const candidates = await prisma.$queryRaw<{ id: string; tags: string }[]>`
    SELECT "id", "tags" FROM "BlogPost"
    WHERE "published" AND "moderation" = 'APPROVED' AND "tags" ILIKE ${`%${loosePattern}%`}
    ORDER BY "createdAt" DESC LIMIT 200`
  const tagged = candidates.flatMap(({ id, tags }) => {
    const tag = splitTags(tags).find((candidate) => tagSlug(candidate) === slug)
    return tag ? [{ id, tag }] : []
  })
  if (tagged.length === 0) return null
  const ids = tagged.slice(0, STORIES_PER_PAGE).map(({ id }) => id)
  const stories = await prisma.blogPost.findMany({ where: { id: { in: ids } }, select: STORY_FIELDS, orderBy: NEWEST_FIRST })
  return { tag: tagged[0].tag, stories }
})

export function splitTags(tags: string | null | undefined): string[] {
  return (tags ?? "").split(",").map((tag) => tag.trim()).filter(Boolean)
}

export interface FrontPage {
  lead: Story | null
  latest: Story[]
  mostRead: Story[]
  sections: { topic: MenuTopic; stories: Story[] }[]
}

const LATEST_ON_FRONT = 5
const MOST_READ_COUNT = 5
const STORIES_PER_SECTION = 4

const EMPTY_FRONT_PAGE: FrontPage = { lead: null, latest: [], mostRead: [], sections: [] }

/** The front page is rendered during a build, which must also work without a database. */
export async function loadFrontPageSafely(): Promise<FrontPage> {
  try {
    return await loadFrontPage()
  } catch (error) {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw error
    console.error("[quickx] could not load the front page while building:", error)
    return EMPTY_FRONT_PAGE
  }
}

/** A story in the lead or the latest list is not repeated in its topic's section. */
async function loadFrontPage(): Promise<FrontPage> {
  const [newest, mostRead, topics] = await Promise.all([
    prisma.blogPost.findMany({ where: LIVE_STORY, select: STORY_FIELDS, orderBy: NEWEST_FIRST, take: LATEST_ON_FRONT + 1 }),
    prisma.blogPost.findMany({ where: LIVE_STORY, select: STORY_FIELDS, orderBy: [{ views: "desc" }, { createdAt: "desc" }], take: MOST_READ_COUNT }),
    loadTopics(),
  ])
  const shown = newest.map(({ id }) => id)
  const sections = await Promise.all(
    topics.map(async (topic) => ({
      topic,
      stories: await newestIn(inTopic(topic.id), shown, STORIES_PER_SECTION),
    }))
  )
  const [lead = null, ...latest] = newest
  return { lead, latest, mostRead, sections: sections.filter(({ stories }) => stories.length > 0) }
}

export const loadArticle = cache((slug: string) => prisma.blogPost.findUnique({ where: { slug, ...LIVE_STORY }, include: { category: { include: { parent: true } }, news: true } }))

export type Article = NonNullable<Awaited<ReturnType<typeof loadArticle>>>

const RELATED_COUNT = 3

function newestIn(category: Prisma.BlogCategoryWhereInput, hiddenIds: string[], take: number): Promise<Story[]> {
  return prisma.blogPost.findMany({ where: { ...LIVE_STORY, category, id: { notIn: hiddenIds } }, select: STORY_FIELDS, orderBy: NEWEST_FIRST, take })
}

/** Newest first, whatever the order of the ids. */
export function loadStoriesById(ids: string[]): Promise<Story[]> {
  return prisma.blogPost.findMany({ where: { ...LIVE_STORY, id: { in: ids } }, select: STORY_FIELDS, orderBy: NEWEST_FIRST })
}

/** For the end of an article: its own subtopic first, then the rest of the topic above it. */
export async function loadReadNext({ id, category }: Article): Promise<Story[]> {
  if (!category) return []
  const closest = await newestIn({ id: category.id }, [id], RELATED_COUNT)
  const missing = RELATED_COUNT - closest.length
  if (!missing || !category.parentId) return closest
  const wider = await newestIn(inTopic(category.parentId), [id, ...closest.map((story) => story.id)], missing)
  return [...closest, ...wider]
}
