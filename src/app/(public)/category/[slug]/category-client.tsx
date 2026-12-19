"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import { Search, SearchX, TriangleAlert, X } from "lucide-react"
import { InlineAds } from "@/components/ads/InlineAds"
import { GovJobRow, type GovListJob } from "@/components/jobs/GovJobRow"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { ListMessage } from "@/components/listing/ListMessage"
import { PrivateJobRowSkeleton } from "@/components/private/PrivateJobRow"
import {
 useInfiniteScroll,
 appendUnique,
 PUBLIC_INFINITE_LIMIT as LIMIT,
} from "@/hooks/useInfiniteScroll"
import { InfiniteListFooter } from "@/components/ui/infinite-list-footer"
import { useDataVersion, withDataVersion } from "@/components/providers/DataVersion"

interface CategoryInfo {
 id: string
 name: string
 slug: string
 jobCount: number
}

export function CategoryClient({ category }: { category: CategoryInfo }) {
 const dataVersion = useDataVersion()
 const [jobs, setJobs] = useState<GovListJob[]>([])
 const [nowMs] = useState(() => Date.now())
 const [total, setTotal] = useState(0)
 const [hasMore, setHasMore] = useState(false)
 const [loading, setLoading] = useState(true)
 const [loadingMore, setLoadingMore] = useState(false)
 const [error, setError] = useState("")
 const [loadMoreError, setLoadMoreError] = useState("")
 const [search, setSearch] = useState("")
 const [debouncedSearch, setDebouncedSearch] = useState("")
 const pageRef = useRef(1)
 const abortRef = useRef<AbortController | null>(null)

 useEffect(() => {
  const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300)
  return () => clearTimeout(timer)
 }, [search])

 const fetchPage = useCallback(async (pageNum: number, replace: boolean, signal: AbortSignal) => {
  if (replace) {
   setLoading(true)
   setError("")
  } else {
   setLoadingMore(true)
   setLoadMoreError("")
  }
  try {
   const params = new URLSearchParams()
   params.set("categoryId", category.id)
   if (debouncedSearch) params.set("search", debouncedSearch)
   params.set("page", String(pageNum))
   params.set("limit", String(LIMIT))

   const res = await fetch(withDataVersion(`/api/jobs?${params}`, dataVersion), { signal })
   const json = await res.json()
   if (signal.aborted) return
   if (json.success) {
    setJobs((prev) => (replace ? json.data : appendUnique(prev, json.data)))
    setTotal(json.pagination.total ?? 0)
    setHasMore(pageNum < (json.pagination.totalPages ?? 1))
    pageRef.current = pageNum
   } else if (replace) {
    setError(json.error || "Failed to fetch jobs")
   } else {
    setLoadMoreError(json.error || "Failed to load more. Please retry.")
   }
  } catch {
   if (signal.aborted) return
   if (replace) setError("Failed to fetch jobs. Please try again.")
   else setLoadMoreError("Failed to load more. Please retry.")
  } finally {
   if (!signal.aborted) {
    if (replace) setLoading(false)
    else setLoadingMore(false)
   }
  }
 }, [debouncedSearch, category.id, dataVersion])

 useEffect(() => {
  abortRef.current?.abort()
  const controller = new AbortController()
  abortRef.current = controller
  pageRef.current = 1
  setHasMore(false)
  fetchPage(1, true, controller.signal)
  return () => controller.abort()
 }, [fetchPage])

 const loadMore = useCallback(() => {
  if (loading || loadingMore || !hasMore) return
  const controller = new AbortController()
  abortRef.current = controller
  fetchPage(pageRef.current + 1, false, controller.signal)
 }, [loading, loadingMore, hasMore, fetchPage])

 const retryInitial = useCallback(() => {
  abortRef.current?.abort()
  const controller = new AbortController()
  abortRef.current = controller
  fetchPage(1, true, controller.signal)
 }, [fetchPage])

 const sentinelRef = useInfiniteScroll({
  hasMore,
  isLoading: loading || loadingMore,
  onLoadMore: loadMore,
 })

 return (
  <div className="cj-home cj-soft text-foreground">
   <div className="cj-container pb-16 pt-5 sm:pt-8">
    <BreadcrumbNav className="mb-5" segments={[{ label: "Jobs", href: "/jobs" }, { label: category.name, href: `/category/${category.slug}` }]} />
    <h1 className="cj-title">{category.name} jobs</h1>

    <div className="cj-card mt-5 flex h-12 max-w-2xl items-center gap-2.5 !rounded-full pl-5 pr-1.5 transition-colors focus-within:!border-foreground">
     <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
     <input
      type="text"
      enterKeyHint="search"
      autoComplete="off"
      aria-label={`Search ${category.name} jobs`}
      placeholder={`Search ${category.name} jobs`}
      value={search}
      onChange={(e) => setSearch(e.target.value)}
      className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
     />
     {search && (
      <button type="button" onClick={() => setSearch("")} className="cj-icon-btn" aria-label="Clear search">
       <X className="h-4 w-4" aria-hidden />
      </button>
     )}
    </div>

    <p className="mb-3 mt-6 text-muted-foreground" role="status">
     {loading ? (
      "Loading jobs"
     ) : (
      <>
       <span className="font-semibold tabular-nums text-foreground">{total.toLocaleString("en-IN")}</span> {total === 1 ? "job" : "jobs"}
      </>
     )}
    </p>

    {loading ? (
     <div className="grid gap-3 md:grid-cols-2">
      {Array.from({ length: 6 }).map((_, i) => (
       <PrivateJobRowSkeleton key={i} />
      ))}
     </div>
    ) : error ? (
     <ListMessage icon={TriangleAlert} title="We couldn't load the jobs" text={error}>
      <button type="button" onClick={retryInitial} className="cj-btn cj-btn-primary">
       Try again
      </button>
     </ListMessage>
    ) : jobs.length === 0 ? (
     <ListMessage icon={SearchX} title="No jobs found" text={search ? "Try a shorter or different search." : `There are no ${category.name} jobs right now. Please check again later.`}>
      {search ? (
       <button type="button" onClick={() => setSearch("")} className="cj-btn cj-btn-primary">
        Clear search
       </button>
      ) : (
       <Link href="/jobs" className="cj-btn cj-btn-primary">
        See all government jobs
       </Link>
      )}
     </ListMessage>
    ) : (
     <>
      <ul className="grid gap-3 md:grid-cols-2" aria-label={`${category.name} jobs`}>
       <InlineAds>
        {jobs.map((job) => (
         <li key={job.id} className="min-w-0">
          <GovJobRow job={job} nowMs={nowMs} />
         </li>
        ))}
       </InlineAds>
      </ul>
      <div className="[&_button]:rounded-full [&_button]:border">
       <InfiniteListFooter
        sentinelRef={sentinelRef}
        hasMore={hasMore}
        loadingMore={loadingMore}
        loadMoreError={loadMoreError}
        onLoadMore={loadMore}
        onRetry={loadMore}
        loadedCount={jobs.length}
        total={total}
        label="jobs"
       />
      </div>
     </>
    )}
   </div>
  </div>
 )
}
