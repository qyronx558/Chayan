export const STORIES_PER_PAGE = 24

const PAGE_NUMBER = /^[1-9]\d{0,4}$/

/**
 * Reads the end of an address: nothing is page 1, "page/3" is page 3.
 * Returns null for anything else, and for "page/1", which would repeat page 1.
 */
export function parsePageSegments(segments: string[] = []): number | null {
  if (segments.length === 0) return 1
  const [word, value] = segments
  if (segments.length !== 2 || word !== "page" || !PAGE_NUMBER.test(value)) return null
  const page = Number(value)
  return page > 1 ? page : null
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / STORIES_PER_PAGE))
}
