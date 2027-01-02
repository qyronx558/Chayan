/** The publication's name and address. A rename or a move to another host only changes this file. */
export const QUICKX = {
  name: "QuickX",
  menuLabel: "QuickX blog",
  tagline: "Big news and hard topics, explained clearly.",
  description: "QuickX explains exams, careers, money, AI and the news that matters in India, in clear language and with sources.",
  email: "contact@chayanjobs.com",
} as const

/** First path segments that belong to pages of the publication, so an article cannot use them. */
export const RESERVED_SLUGS = ["about", "latest", "search", "share-image", "tag", "topic"]

const BASE_PATH = "/blog"

export function blogUrl(path = ""): string {
  return `${BASE_PATH}${path}`
}

export function articleUrl(slug: string): string {
  return blogUrl(`/${slug}`)
}

/** Link props for places outside QuickX, where its pages open in their own tab. Empty for every other address. */
export function quickxLinkProps(href: string): { target?: "_blank"; rel?: string } {
  const isQuickX = href === BASE_PATH || href.startsWith(`${BASE_PATH}/`)
  return isQuickX ? { target: "_blank", rel: "noopener" } : {}
}

/** A route of its own: the address Next.js gives an `opengraph-image` file here ends in a code that cannot be linked to. */
export function shareImageUrl(slug?: string): string {
  return slug ? `${articleUrl(slug)}/share-image` : blogUrl("/share-image")
}

export function tagSlug(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, "-")
}

/** Reads the tag out of an address, which may still be percent-encoded. */
export function readTagSlug(segment: string): string {
  try {
    return tagSlug(decodeURIComponent(segment))
  } catch {
    return tagSlug(segment)
  }
}

export function tagUrl(tag: string): string {
  return blogUrl(`/tag/${encodeURIComponent(tagSlug(tag))}`)
}

function pageSuffix(page: number): string {
  return page > 1 ? `/page/${page}` : ""
}

/** What a topic's address needs: its own slug, and that of the topic above it. */
export interface TopicAddress {
  slug: string
  parent?: { slug: string } | null
}

export function topicUrl({ slug, parent }: TopicAddress, page = 1): string {
  const path = parent ? `${parent.slug}/${slug}` : slug
  return blogUrl(`/topic/${path}${pageSuffix(page)}`)
}

export function latestUrl(page = 1): string {
  return blogUrl(`/latest${pageSuffix(page)}`)
}
