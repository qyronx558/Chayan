import { cache } from "react"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { topicUrl, type TopicAddress } from "./brand"
import { LIVE_STORY } from "./live-story"

/** A subtopic with fewer stories is left out of menus and search engines. */
export const MIN_SUBTOPIC_STORIES = 3

/** Shown before the other topics, which are in alphabetical order. */
const FIRST_TOPIC = "news"

const TOPIC_FIELDS = {
  id: true,
  name: true,
  slug: true,
  description: true,
  parent: { select: { slug: true, name: true } },
  _count: { select: { posts: { where: LIVE_STORY } } },
} as const satisfies Prisma.BlogCategorySelect

const TREE_FIELDS = { ...TOPIC_FIELDS, children: { select: TOPIC_FIELDS, orderBy: { name: "asc" } } } as const satisfies Prisma.BlogCategorySelect

export type Topic = Prisma.BlogCategoryGetPayload<{ select: typeof TOPIC_FIELDS }>
type TopicTree = Prisma.BlogCategoryGetPayload<{ select: typeof TREE_FIELDS }>

export interface MenuTopic extends Topic {
  subtopics: Topic[]
}

/** Stories of a main topic include those of its subtopics. */
export function inTopic(topicId: string): Prisma.BlogCategoryWhereInput {
  return { OR: [{ id: topicId }, { parentId: topicId }] }
}

const hasEnoughStories = (subtopic: Topic) => subtopic._count.posts >= MIN_SUBTOPIC_STORIES

const hasAnyStory = ({ _count, children }: TopicTree) => _count.posts + children.reduce((sum, child) => sum + child._count.posts, 0) > 0

function toMenuTopic({ children, ...topic }: TopicTree): MenuTopic {
  return { ...topic, subtopics: children.filter(hasEnoughStories) }
}

/** Main topics that have something to read, each with the subtopics worth a menu entry. */
export const loadTopics = cache(async (): Promise<MenuTopic[]> => {
  const topics = await prisma.blogCategory.findMany({ where: { parentId: null }, select: TREE_FIELDS, orderBy: { name: "asc" } })
  const filled = topics.filter(hasAnyStory).map(toMenuTopic)
  return [...filled.filter(({ slug }) => slug === FIRST_TOPIC), ...filled.filter(({ slug }) => slug !== FIRST_TOPIC)]
})

/** Menus are on every page, so a failed lookup leaves them short instead of breaking the page. */
export async function loadMenuTopics(): Promise<MenuTopic[]> {
  try {
    return await loadTopics()
  } catch (error) {
    console.error("[quickx] could not load the topics for the menu:", error)
    return []
  }
}

export const loadTopic = cache(async (slug: string): Promise<MenuTopic | null> => {
  const topic = await prisma.blogCategory.findUnique({ where: { slug }, select: TREE_FIELDS })
  return topic && toMenuTopic(topic)
})

/** Links from the main topic down to the given one. */
export function topicTrail(topic: (TopicAddress & { name: string; parent?: { slug: string; name: string } | null }) | null) {
  if (!topic) return []
  const levels = topic.parent ? [topic.parent, topic] : [topic]
  return levels.map((level) => ({ label: level.name, href: topicUrl(level) }))
}
