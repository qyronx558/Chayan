import { z } from "zod"

const paragraphs = (max: number) => z.array(z.string().trim().min(1).max(1_200)).max(max)

/** Plain text only. The code makes the HTML, so nothing from a web site can reach the page as markup. */
export const draftSchema = z.object({
  title: z.string().trim().min(20).max(110),
  excerpt: z.string().trim().min(40).max(240),
  whatHappened: paragraphs(5).min(1),
  whyItMatters: paragraphs(4).min(1),
  background: paragraphs(4),
  whatNext: paragraphs(3),
  tags: z.array(z.string().trim().min(2).max(40).regex(/^[^,]+$/)).min(1).max(4),
})

export type Draft = z.infer<typeof draftSchema>

const SECTIONS = [
  ["whatHappened", "What happened"],
  ["whyItMatters", "Why it matters"],
  ["background", "The background"],
  ["whatNext", "What happens next"],
] as const

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

export function toHtml(draft: Draft): string {
  return SECTIONS.filter(([key]) => draft[key].length > 0)
    .map(([key, heading]) => `<h2>${heading}</h2>${draft[key].map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}`)
    .join("")
}

export function textOf(draft: Draft): string {
  return [draft.title, draft.excerpt, ...SECTIONS.flatMap(([key]) => draft[key])].join("\n")
}
