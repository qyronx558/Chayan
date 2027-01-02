export const STORIES_PER_PAGE = 24

/** No topic can be called this, because it marks a page number in an address. */
export const PAGE_WORD = "page"

const PAGE_NUMBER = /^[1-9]\d{0,4}$/

/**
 * Reads the end of an address: nothing is page 1, "page/3" is page 3.
 * Returns null for anything else, and for "page/1", which would repeat page 1.
 */
export function parsePageSegments(segments: string[] = []): number | null {
  if (segments.length === 0) return 1
  const [word, value] = segments
  if (segments.length !== 2 || word !== PAGE_WORD || !PAGE_NUMBER.test(value)) return null
  const page = Number(value)
  return page > 1 ? page : null
}

export interface TopicPath {
  slugs: string[]
  page: number
}

/** Splits "ai-technology/how-ai-works/page/2" into its topics and page number. */
export function parseTopicPath(segments: string[]): TopicPath | null {
  const pageStart = segments.indexOf(PAGE_WORD)
  const slugs = pageStart < 0 ? segments : segments.slice(0, pageStart)
  const page = parsePageSegments(pageStart < 0 ? [] : segments.slice(pageStart))
  const hasTopic = slugs.length === 1 || slugs.length === 2
  return hasTopic && page ? { slugs, page } : null
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / STORIES_PER_PAGE))
}
