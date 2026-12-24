"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { appendUnique, PUBLIC_INFINITE_LIMIT, useInfiniteScroll } from "@/hooks/useInfiniteScroll"
import { useDataVersion, withDataVersion } from "@/components/providers/DataVersion"
import { useInitialListing } from "@/components/providers/InitialListing"
import { filterKey, type ListingFilters } from "@/lib/listing/initial"

interface UseInfiniteListingOptions {
  endpoint: string
  params: ListingFilters
  limit?: number
  enabled?: boolean
}

interface ListingResponse<T> {
  success?: boolean
  data?: T[]
  error?: string
  pagination?: { page?: number; limit?: number; total?: number; totalPages?: number; nextCursor?: string | null }
}

/**
 * Shared list state for public catalogue pages.
 * - starts from the rows that came with the page, and keeps them if the API cannot be reached
 * - aborts stale requests when filters change
 * - keeps the current results visible while a filter refresh is in flight
 * - appends unique pages for infinite scroll
 */
export function useInfiniteListing<T extends { id: string }>({
  endpoint,
  params,
  limit = PUBLIC_INFINITE_LIMIT,
  enabled = true,
}: UseInfiniteListingOptions) {
  const paramsKey = filterKey(params)
  const version = useDataVersion()

  const initial = useInitialListing(endpoint, paramsKey)

  const [items, setItems] = useState<T[]>((initial?.items as T[] | undefined) ?? [])
  const [total, setTotal] = useState(initial?.total ?? 0)
  const [hasMore, setHasMore] = useState((initial?.totalPages ?? 0) > 1)
  const [loading, setLoading] = useState(!initial)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState("")
  const [loadMoreError, setLoadMoreError] = useState("")

  const pageRef = useRef(1)
  const cursorRef = useRef<string | null>(initial?.nextCursor ?? null)
  const abortRef = useRef<AbortController | null>(null)
  const loadedOnceRef = useRef(initial !== null)
  const preloadedKeyRef = useRef(initial ? paramsKey : null)

  const fetchPage = useCallback(
    async (pageNum: number, replace: boolean, signal: AbortSignal) => {
      if (replace) {
        if (loadedOnceRef.current) setRefreshing(true)
        else setLoading(true)
        setError("")
      } else {
        setLoadingMore(true)
        setLoadMoreError("")
      }

      try {
        const query = new URLSearchParams(paramsKey)
        if (!replace && cursorRef.current) query.set("cursor", cursorRef.current)
        else query.set("page", String(pageNum))
        query.set("limit", String(limit))

        const res = await fetch(withDataVersion(`${endpoint}?${query.toString()}`, version), { signal })
        const json = (await res.json()) as ListingResponse<T>
        if (signal.aborted) return

        if (json.success) {
          const pageItems = json.data ?? []
          setItems((prev) => (replace ? pageItems : appendUnique(prev, pageItems)))
          if (replace || json.pagination?.total !== undefined) setTotal(json.pagination?.total ?? 0)
          const nextCursor = json.pagination?.nextCursor
          cursorRef.current = nextCursor ?? null
          setHasMore(nextCursor !== undefined ? nextCursor !== null : pageNum < (json.pagination?.totalPages ?? 1))
          pageRef.current = pageNum
          loadedOnceRef.current = true
        } else if (replace) {
          setError(json.error || "Failed to load content")
        } else {
          setLoadMoreError(json.error || "Failed to load more. Please retry.")
        }
      } catch {
        if (signal.aborted) return
        if (replace) setError("Failed to load content. Please try again.")
        else setLoadMoreError("Failed to load more. Please retry.")
      } finally {
        if (!signal.aborted) {
          setLoading(false)
          setRefreshing(false)
          setLoadingMore(false)
        }
      }
    },
    [endpoint, paramsKey, limit, version]
  )

  useEffect(() => {
    if (!enabled || preloadedKeyRef.current === paramsKey) return
    preloadedKeyRef.current = null
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    pageRef.current = 1
    setHasMore(false)
    fetchPage(1, true, controller.signal)
    return () => controller.abort()
  }, [fetchPage, enabled, paramsKey])

  const loadMore = useCallback(() => {
    if (loading || refreshing || loadingMore || !hasMore) return
    const controller = new AbortController()
    abortRef.current = controller
    fetchPage(pageRef.current + 1, false, controller.signal)
  }, [loading, refreshing, loadingMore, hasMore, fetchPage])

  const retry = useCallback(() => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    pageRef.current = 1
    fetchPage(1, true, controller.signal)
  }, [fetchPage])

  const sentinelRef = useInfiniteScroll({
    hasMore,
    isLoading: loading || refreshing || loadingMore,
    onLoadMore: loadMore,
  })

  return {
    items,
    total,
    hasMore,
    loading,
    refreshing,
    loadingMore,
    error,
    loadMoreError,
    loadMore,
    retry,
    sentinelRef,
  }
}
