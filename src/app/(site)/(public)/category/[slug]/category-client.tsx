"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Search, SearchX, TriangleAlert, X } from "lucide-react"
import { InlineAds } from "@/components/ads/InlineAds"
import { GovJobRow, type GovListJob } from "@/components/jobs/GovJobRow"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { ListMessage } from "@/components/listing/ListMessage"
import { PrivateJobRowSkeleton } from "@/components/private/PrivateJobRow"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { InfiniteListFooter } from "@/components/ui/infinite-list-footer"

interface CategoryInfo {
 id: string
 name: string
 slug: string
}

export function CategoryClient({ category }: { category: CategoryInfo }) {
 const searchParams = useSearchParams()
 const [nowMs] = useState(() => Date.now())
 const [search, setSearch] = useState(searchParams.get("search") ?? "")
 const debouncedSearch = useDebouncedValue(search.trim(), 300)
 const params = useMemo(() => ({ categoryId: category.id, search: debouncedSearch }), [category.id, debouncedSearch])
 const { items: jobs, total, hasMore, loading, loadingMore, error, loadMoreError, loadMore, retry, sentinelRef } = useInfiniteListing<GovListJob>({ endpoint: "/api/jobs", params })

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
    ) : error && jobs.length === 0 ? (
     <ListMessage icon={TriangleAlert} title="We couldn't load the jobs" text={error}>
      <button type="button" onClick={retry} className="cj-btn cj-btn-primary">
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
