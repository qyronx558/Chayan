/**
 * Text rules for result, admit card, answer key, syllabus and admission pages.
 *
 * Imported notices carried the same two sentences on every page. Repeated text adds no
 * value for readers and makes hundreds of pages look machine-made, so it is removed when
 * the page renders, and only the text that is left decides whether a page is indexed.
 */

const TEMPLATE_SENTENCES = [
  /This ChayanJobs summary is written as an original,? user-focused update rather than copied source text\.?/gi,
  /Candidates should verify their details only through the official authority link, keep a copy of the result-related document, and carefully read any next-stage instructions such as counselling, document verification, skill\/physical test, interview or joining requirements\.?/gi,
]

const EMPTY_PARAGRAPH = /<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi

/** Below this many characters of its own text, a document page stays out of search and ads. */
export const MIN_DOCUMENT_TEXT_CHARS = 400

export function stripTemplateText(html: string | null | undefined): string | null {
  if (!html) return null
  let out = html
  for (const sentence of TEMPLATE_SENTENCES) out = out.replace(sentence, "")
  out = out.replace(EMPTY_PARAGRAPH, "").trim()
  return plainText(out) ? out : null
}

export function plainText(html: string | null | undefined): string {
  if (!html) return ""
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
}

/** A plain-text excerpt for meta descriptions, cut at a word boundary. */
export function excerpt(html: string | null | undefined, maxChars = 160): string {
  const text = plainText(html)
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars - 3).replace(/\s+\S*$/, "")}...`
}

export function isThinDocument(html: string | null | undefined): boolean {
  return plainText(stripTemplateText(html)).length < MIN_DOCUMENT_TEXT_CHARS
}
