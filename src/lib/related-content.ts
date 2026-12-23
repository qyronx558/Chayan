import "server-only"
import { logAndReturn } from "@/lib/log-fallback"
import { loadHits } from "@/lib/search-engine"
import type { SearchHit, SearchKind } from "@/lib/search-types"
import { fetchRelated } from "@/lib/semantic-search"

const MAX_SHOWN = 6
/** Asks for more than are shown, because some may be on the page already or no longer public. */
const CANDIDATES = 14

const HELP: SearchKind[] = ["blog", "guide", "tool"]
const GOVERNMENT: SearchKind[] = ["job", "result", "admit_card", "answer_key", "syllabus", "admission", ...HELP]
/** Copied company jobs are kept out of Google, so only private pages link to private jobs. */
const PRIVATE: SearchKind[] = ["private_job", "company", ...HELP]

function linkedKinds(kind: SearchKind): SearchKind[] {
  return kind === "private_job" || kind === "company" ? PRIVATE : GOVERNMENT
}

/** Public pages about the same thing, best first. Empty when the search service is off or down. */
export async function relatedContent(kind: SearchKind, id: string, shownSlugs: string[]): Promise<SearchHit[]> {
  const related = await fetchRelated(kind, id, linkedKinds(kind), CANDIDATES)
  if (!related.length) return []
  const hits = await loadHits(related).catch(logAndReturn("related-content", [] as SearchHit[]))
  return hits.filter((hit) => !shownSlugs.includes(hit.slug)).slice(0, MAX_SHOWN)
}
