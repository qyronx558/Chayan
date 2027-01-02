import { cache } from "react"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { cleanTitle } from "@/lib/card-helpers"
import { articleUrl, topicUrl } from "./brand"
import { LIVE_STORY } from "./live-story"
import { loadStoriesById, type Article, type Story } from "./stories"
import { linkTerms, type LinkTerm } from "./wiki-links"

const TERM_FIELDS = {
  term: true,
  aliases: true,
  meaning: true,
  post: { select: { slug: true, title: true, published: true, moderation: true } },
  topic: { select: { slug: true, name: true, parent: { select: { slug: true } } } },
} as const satisfies Prisma.BlogTermSelect

type TermRow = Prisma.BlogTermGetPayload<{ select: typeof TERM_FIELDS }>

/** A term leads to its article, or to its topic while the article is not public. */
function targetOf({ post, topic }: TermRow): Pick<LinkTerm, "href" | "title"> | null {
  const isPostLive = post?.published === LIVE_STORY.published && post.moderation === LIVE_STORY.moderation
  if (isPostLive) return { href: articleUrl(post.slug), title: cleanTitle(post.title) }
  return topic && { href: topicUrl(topic), title: topic.name }
}

const loadTerms = cache(async (): Promise<LinkTerm[]> => {
  const rows = await prisma.blogTerm.findMany({ select: TERM_FIELDS, orderBy: { term: "asc" } })
  return rows.flatMap((row) => {
    const target = targetOf(row)
    return target ? [{ ...target, names: [row.term, ...row.aliases], meaning: row.meaning }] : []
  })
})

const withoutLinksTo = (terms: LinkTerm[], href: string) => terms.filter((term) => term.href !== href)

/** The article's text with links to the pages that explain its terms. */
export async function linkArticleTerms(html: string, slug: string): Promise<string> {
  return linkTerms(html, withoutLinksTo(await loadTerms(), articleUrl(slug)))
}

const MENTIONS_SHOWN = 5
const MENTION_CANDIDATES = 20

/** A rough search in the database. Which of these really link here is decided by linking them. */
function findMentionCandidates({ id, slug }: Article, names: string[]): Promise<{ id: string; slug: string; content: string }[]> {
  const address = `%${articleUrl(slug)}"%`
  const words = names.map((name) => name.replace(/[^\p{L}\p{N} ]/gu, "\\$&").replace(/ /g, "\\s+")).join("|")
  const mentionsTerm = names.length > 0 ? Prisma.sql`OR "content" ~* ${`\\m(${words})\\M`}` : Prisma.empty
  return prisma.$queryRaw`
    SELECT "id", "slug", "content" FROM "BlogPost"
    WHERE "published" AND "moderation" = 'APPROVED' AND "id" <> ${id} AND ("content" LIKE ${address} ${mentionsTerm})
    ORDER BY "createdAt" DESC LIMIT ${MENTION_CANDIDATES}`
}

/** Newest articles whose text links to this one. */
export async function loadMentions(article: Article): Promise<Story[]> {
  const href = articleUrl(article.slug)
  const terms = await loadTerms()
  const names = terms.filter((term) => term.href === href).flatMap((term) => term.names)
  const candidates = await findMentionCandidates(article, names)
  const linking = candidates.filter(({ slug, content }) => linkTerms(content, withoutLinksTo(terms, articleUrl(slug))).includes(`${href}"`))
  return loadStoriesById(linking.slice(0, MENTIONS_SHOWN).map(({ id }) => id))
}
