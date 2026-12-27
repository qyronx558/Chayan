import "server-only"
import { logAndReturn } from "@/lib/log-fallback"
import { SEARCH_KINDS, type SearchKind, type SearchSort } from "@/lib/search-types"

/**
 * Client of the chayanjobs-semantic service, which ranks content by keywords and meaning.
 * It returns ids only: rows are always read from our own database, so the service can never
 * show a post that is unpublished here. See docs/semantic-search.md.
 */

const TIMEOUT_MS = 1_500
const PAUSE_AFTER_FAILURE_MS = 30_000
const RELATED_CACHE_SECONDS = 2_592_000

export interface SemanticQuery {
  q: string
  kind: SearchKind | null
  sort: SearchSort
  since: Date | null
  openOnly: boolean
  offset: number
  limit: number
}

export interface SemanticRanking {
  /** Content published after this moment is not in the index yet. */
  indexedAt: Date
  total: number
  facets: Partial<Record<SearchKind, number>>
  hits: RankedId[]
}

export interface RankedId {
  kind: SearchKind
  id: string
  score: number
}

let pausedUntil = 0

/** Null when the service is not configured or not answering; callers then use the built-in search. */
export async function fetchSemanticRanking(query: SemanticQuery): Promise<SemanticRanking | null> {
  return unlessUnavailable(null, async (baseUrl) => {
    const response = await request(`${baseUrl}/v1/search?${toParams(query)}`, { cache: "no-store" })
    if (!response.ok) throw new Error(`Semantic search answered HTTP ${response.status}`)
    const { indexed_at, total, facets, hits } = await response.json()
    return { indexedAt: new Date(indexed_at), total, facets, hits: hits.filter(isKnownKind) }
  })
}

/** Ids of content about the same thing, best first. The answer is cached with the page that shows it. */
export async function fetchRelated(kind: SearchKind, id: string, among: SearchKind[], limit: number): Promise<RankedId[]> {
  return unlessUnavailable([], async (baseUrl) => {
    const params = new URLSearchParams([...among.map((other) => ["among", other]), ["limit", String(limit)]])
    const response = await request(`${baseUrl}/v1/related/${kind}/${encodeURIComponent(id)}?${params}`, {
      next: { revalidate: RELATED_CACHE_SECONDS },
    })
    if (response.status === 404) return [] // published after the last index
    if (!response.ok) throw new Error(`Related content answered HTTP ${response.status}`)
    return (await response.json()).hits.filter(isKnownKind)
  })
}

async function unlessUnavailable<T>(fallback: T, ask: (baseUrl: string) => Promise<T>): Promise<T> {
  const baseUrl = process.env.SEMANTIC_SEARCH_URL?.replace(/\/+$/, "")
  if (!baseUrl || Date.now() < pausedUntil) return fallback
  return ask(baseUrl).catch((error) => {
    pausedUntil = Date.now() + PAUSE_AFTER_FAILURE_MS
    return logAndReturn("semantic-search", fallback)(error)
  })
}

function request(url: string, options: RequestInit): Promise<Response> {
  const key = process.env.SEMANTIC_SEARCH_KEY
  return fetch(url, {
    headers: key ? { Authorization: `Bearer ${key}` } : {},
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...options,
  })
}

/** The service may learn a new kind of content before this site does. */
function isKnownKind(hit: RankedId): boolean {
  return SEARCH_KINDS.includes(hit.kind)
}

function toParams({ q, kind, sort, since, openOnly, offset, limit }: SemanticQuery): URLSearchParams {
  const params = new URLSearchParams({ q, sort, offset: String(offset), limit: String(limit) })
  if (kind) params.set("kind", kind)
  if (since) params.set("since", since.toISOString())
  if (openOnly) params.set("open", "true")
  return params
}
