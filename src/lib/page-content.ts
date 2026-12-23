const INVISIBLE_ELEMENTS = /<(head|script|style|noscript|template)\b/gi
const VISIBLE_ELEMENTS = /<(img|iframe|frame|input|select|textarea|object|embed)\b/i
/** Pages drawn by JavaScript arrive with at most a few stray characters of text. */
const MIN_TEXT_LENGTH = 20

/**
 * False for the empty shell of a page that JavaScript fills in later. Such a
 * page stays blank when it is served from another address.
 */
export function hasVisibleContent(html: string): boolean {
  const visible = withoutInvisibleElements(html)
  if (VISIBLE_ELEMENTS.test(visible)) return true
  const text = visible.replace(/<[^<>]*>/g, " ").replace(/&nbsp;|\s+/g, " ").trim()
  return text.length >= MIN_TEXT_LENGTH
}

/** Single pass over the page, so a huge or malformed document stays cheap to check. */
function withoutInvisibleElements(html: string): string {
  const kept: string[] = []
  let position = 0
  INVISIBLE_ELEMENTS.lastIndex = 0
  for (let match = INVISIBLE_ELEMENTS.exec(html); match; match = INVISIBLE_ELEMENTS.exec(html)) {
    kept.push(html.slice(position, match.index))
    const closing = new RegExp(`</${match[1]}\\s*>`, "gi")
    closing.lastIndex = INVISIBLE_ELEMENTS.lastIndex
    if (!closing.exec(html)) return kept.join(" ")
    position = closing.lastIndex
    INVISIBLE_ELEMENTS.lastIndex = position
  }
  kept.push(html.slice(position))
  return kept.join(" ")
}
