import "server-only"
import { logAndReturn } from "@/lib/log-fallback"
import type { SearchKind, SearchSort } from "@/lib/search-types"

/**
 * Client of the chayanjobs-semantic service, which ranks content by keywords and meaning.
 * It returns ids only: rows are always read from our own database, so the service can never
 * show a post that is unpublished here. See docs/semantic-search.md.
 */

const TIMEOUT_MS = 1_500
const PAUSE_AFTER_FAILURE_MS = 30_000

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
  hits: { kind: SearchKind; id: string; score: number }[]
}

let pausedUntil = 0

/** Null when the service is not configured or not answering; callers then use the built-in search. */
export async function fetchSemanticRanking(query: SemanticQuery): Promise<SemanticRanking | null> {
  const baseUrl = process.env.SEMANTIC_SEARCH_URL
  if (!baseUrl || Date.now() < pausedUntil) return null
  return requestRanking(baseUrl, query).catch((error) => {
    pausedUntil = Date.now() + PAUSE_AFTER_FAILURE_MS
    return logAndReturn("semantic-search", null)(error)
  })
}

async function requestRanking(baseUrl: string, query: SemanticQuery): Promise<SemanticRanking> {
  const key = process.env.SEMANTIC_SEARCH_KEY
  const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/v1/search?${toParams(query)}`, {
    headers: key ? { Authorization: `Bearer ${key}` } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`Semantic search answered HTTP ${response.status}`)
  const { indexed_at, total, facets, hits } = await response.json()
  return { indexedAt: new Date(indexed_at), total, facets, hits }
}

function toParams({ q, kind, sort, since, openOnly, offset, limit }: SemanticQuery): URLSearchParams {
  const params = new URLSearchParams({ q, sort, offset: String(offset), limit: String(limit) })
  if (kind) params.set("kind", kind)
  if (since) params.set("since", since.toISOString())
  if (openOnly) params.set("open", "true")
  return params
}
