// Multiples of 6 keep two- and three-column grids free of gaps.
const FIRST_AD_AFTER = 6
const ROWS_BETWEEN_ADS = 12
const MAX_ADS_PER_LIST = 4

/** Whether an ad follows the row at `index`. Never after the last row. */
export function hasAdAfterRow(index: number, rowCount: number): boolean {
  const rowsPastFirstAd = index + 1 - FIRST_AD_AFTER
  if (rowsPastFirstAd < 0 || index === rowCount - 1) return false
  return rowsPastFirstAd % ROWS_BETWEEN_ADS === 0 && rowsPastFirstAd / ROWS_BETWEEN_ADS < MAX_ADS_PER_LIST
}

const MIN_HEADINGS_TO_SPLIT = 3
const CONTAINER_TAG = /<(\/?)(?:div|section|article|aside|ul|ol|table|blockquote|figure|details)\b[^>]*>/gi

function isOutsideContainers(htmlBefore: string): boolean {
  let depth = 0
  for (const [, closing] of htmlBefore.matchAll(CONTAINER_TAG)) depth += closing ? -1 : 1
  return depth === 0
}

/**
 * Cuts an article before the h2 nearest its middle, so an ad sits between two
 * sections. Short articles, and ones with no safe cut, come back whole.
 */
export function splitArticleForAd(html: string): [string, string | null] {
  const headings = [...html.matchAll(/<h2\b/gi)].map((match) => match.index)
  if (headings.length < MIN_HEADINGS_TO_SPLIT) return [html, null]
  const middle = html.length / 2
  const cut = headings
    .slice(1)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))
    .find((index) => isOutsideContainers(html.slice(0, index)))
  return cut === undefined ? [html, null] : [html.slice(0, cut), html.slice(cut)]
}
