import type { SearchKind } from "@/lib/search-types"
import { sitePages, type SitePage } from "@/lib/site-pages"

/** Chosen by hand: a guide helps with every post of a kind, so similarity to one post cannot find it. */
export const HELPFUL_URLS: Partial<Record<SearchKind, string[]>> = {
  job: ["/docs/how-to-read-a-recruitment-notification", "/docs/documents-for-government-job-applications", "/tools/age-calculator", "/tools/photo-resizer"],
  result: ["/docs/after-the-exam-answer-key-cut-off-merit-list", "/docs/documents-for-government-job-applications"],
  admit_card: ["/docs/exam-day-checklist", "/docs/spot-fake-government-job-offers"],
  answer_key: ["/tools/marks-calculator", "/docs/after-the-exam-answer-key-cut-off-merit-list", "/docs/age-relaxation-and-reservation"],
  syllabus: ["/docs/how-to-read-a-recruitment-notification", "/tools/eligibility-checker"],
  admission: ["/docs/documents-for-government-job-applications", "/tools/photo-resizer", "/tools/document-kit"],
  private_job: ["/docs/private-jobs"],
}

export function helpfulPages(kind: SearchKind): SitePage[] {
  const pages = new Map(sitePages().map((page) => [page.url, page]))
  return (HELPFUL_URLS[kind] ?? []).flatMap((url) => pages.get(url) ?? [])
}
