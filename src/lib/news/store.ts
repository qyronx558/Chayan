import { recordCreated, updatePost, type AgentRun } from "@/lib/agents/operator"
import { todayIST } from "@/lib/ingest/normalize"
import { prisma } from "@/lib/prisma"
import { LIVE_STORY } from "@/lib/quickx/live-story"
import { slugify } from "@/lib/utils"
import { parseNewsSources, type NewsSource } from "./sources"

export const NEWS_TOPIC = "news"
export const NEWS_DESK = "news-desk"
const AUTHOR = "QuickX Team"
const MAX_SLUG_LENGTH = 80
const HOUR_MS = 3_600_000
const REMEMBERED_DAYS = 7

/** A story that is ready for readers. */
export interface NewsPost {
  title: string
  excerpt: string
  content: string
  tags: string[]
  topicSlug: string
  sources: NewsSource[]
}

/** A post of the last days, so that the same event is not written twice. */
export interface CoveredPost {
  id: string
  title: string
  excerpt: string
  content: string
  sources: NewsSource[]
  /** Null for an article that the newsroom did not write as news. It is never changed. */
  updatedAt: Date | null
}

export async function loadCoveredPosts(now: Date): Promise<CoveredPost[]> {
  const since = new Date(now.getTime() - REMEMBERED_DAYS * 24 * HOUR_MS)
  const posts = await prisma.blogPost.findMany({
    where: { createdAt: { gte: since } },
    select: { id: true, title: true, excerpt: true, content: true, published: true, moderation: true, news: true },
    orderBy: { createdAt: "desc" },
  })
  const known = posts.map(({ id, title, excerpt, content, published, moderation, news }) => {
    const isLive = published === LIVE_STORY.published && moderation === LIVE_STORY.moderation
    return { id, title, excerpt: excerpt ?? "", content: content ?? "", sources: parseNewsSources(news?.sources), updatedAt: isLive && news ? news.updatedAt : null }
  })
  return [...known, ...(await loadRemovedPosts(since, posts.map(({ id }) => id)))]
}

const writtenSince = (since: Date) => ({ agent: NEWS_DESK, kind: "CREATE", entity: "BlogPost", createdAt: { gte: since } }) as const

/** Somebody took these stories down, so they must not come back. Only their address is still known. */
async function loadRemovedPosts(since: Date, existingIds: string[]): Promise<CoveredPost[]> {
  const removed = await prisma.agentAction.findMany({ where: { ...writtenSince(since), entityId: { notIn: existingIds } }, select: { entityId: true, slug: true } })
  return removed.map(({ entityId, slug }) => ({ id: entityId, title: (slug ?? "").replace(/-/g, " "), excerpt: "", content: "", sources: [], updatedAt: null }))
}

/** Counts removed stories too, so that taking one down does not make room for another. */
export function countNewsToday(now: Date): Promise<number> {
  return prisma.agentAction.count({ where: writtenSince(new Date(`${todayIST(now)}T00:00:00+05:30`)) })
}

export function loadNewsTopics(): Promise<{ id: string; slug: string; name: string }[]> {
  return prisma.blogCategory.findMany({
    where: { OR: [{ slug: NEWS_TOPIC }, { parent: { slug: NEWS_TOPIC } }] },
    select: { id: true, slug: true, name: true },
  })
}

async function freeSlug(title: string, now: Date): Promise<string> {
  const slug = slugify(title).slice(0, MAX_SLUG_LENGTH).replace(/-+$/, "")
  const isTaken = await prisma.blogPost.count({ where: { slug } })
  return isTaken ? `${slug}-${todayIST(now)}-${now.getTime().toString(36).slice(-4)}` : slug
}

/** Goes live at once. Unlike a post from Admin, it alerts nobody. */
export async function publishNews(run: AgentRun, { topicSlug, sources, tags, ...text }: NewsPost, now: Date): Promise<string> {
  const topics = await loadNewsTopics()
  const topic = topics.find(({ slug }) => slug === topicSlug) ?? topics.find(({ slug }) => slug === NEWS_TOPIC)
  if (!topic) throw new Error("Could not publish news: the News topic does not exist")
  const slug = await freeSlug(text.title, now)
  const post = await prisma.blogPost.create({
    data: { ...text, ...LIVE_STORY, slug, tags: tags.join(", "), author: AUTHOR, categoryId: topic.id, news: { create: { sources } } },
    select: { id: true },
  })
  await recordCreated(run, { entity: "BlogPost", id: post.id }, slug, `News from ${sources.length} sources`)
  return slug
}

/** The title and the address stay, because people have already shared them. */
export async function updateNews(run: AgentRun, postId: string, { excerpt, content, tags, sources }: NewsPost, now: Date): Promise<string> {
  const { slug } = await updatePost(run, { entity: "BlogPost", id: postId }, { excerpt, content, tags: tags.join(", ") }, "The story has new facts")
  await prisma.newsStory.update({ where: { postId }, data: { sources, updatedAt: now, updates: { increment: 1 } } })
  return slug
}

const LATEST_COUNT = 20

export interface NewsRow {
  id: string
  title: string
  slug: string
  isLive: boolean
  createdAt: string
  updates: number
  sources: NewsSource[]
}

export async function loadLatestNews(): Promise<NewsRow[]> {
  const stories = await prisma.newsStory.findMany({
    orderBy: { createdAt: "desc" },
    take: LATEST_COUNT,
    include: { post: { select: { id: true, title: true, slug: true, published: true, moderation: true } } },
  })
  return stories.map(({ post: { id, title, slug, published, moderation }, createdAt, updates, sources }) => ({
    id,
    title,
    slug,
    updates,
    isLive: published === LIVE_STORY.published && moderation === LIVE_STORY.moderation,
    createdAt: createdAt.toISOString(),
    sources: parseNewsSources(sources),
  }))
}
