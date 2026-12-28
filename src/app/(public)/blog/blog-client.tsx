"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import Link from "next/link"
import { LayoutGrid, Rows3, Rss, SearchX, TriangleAlert } from "lucide-react"
import { InlineAds } from "@/components/ads/InlineAds"
import { BlogCard, BlogCardSkeleton } from "@/components/blog/BlogCard"
import { ListSearchBar } from "@/components/listing/ListFilters"
import { ListMessage } from "@/components/listing/ListMessage"
import { getReadingTimeMinutes } from "@/lib/blog-prose"
import { cleanTitle, filterValidItems } from "@/lib/card-helpers"
import { formatCompact } from "@/lib/utils"
import {
 useInfiniteScroll,
 appendUnique,
 PUBLIC_INFINITE_LIMIT as LIMIT,
} from "@/hooks/useInfiniteScroll"
import { InfiniteListFooter } from "@/components/ui/infinite-list-footer"
import { useDataVersion, withDataVersion } from "@/components/providers/DataVersion"

interface BlogCategory {
 id: string
 name: string
 slug: string
 description: string | null
 icon: string | null
 color: string | null
}

interface BlogPost {
 id: string
 title: string
 slug: string
 excerpt: string | null
 author: string | null
 image: string | null
 tags: string | null
 categoryId: string | null
 category: { id: string; name: string; slug: string; color: string | null } | null
 published: boolean
 views: number
 content?: string | null
 createdAt: string
}

type SortKey = "latest" | "popular" | "quick"

const SORTS: { key: SortKey; label: string }[] = [
 { key: "latest", label: "Latest" },
 { key: "popular", label: "Most read" },
 { key: "quick", label: "Quick reads" },
]

const GRID = "grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"

export function BlogClient() {
 const dataVersion = useDataVersion()
 const [posts, setPosts] = useState<BlogPost[]>([])
 const [popular, setPopular] = useState<BlogPost[]>([])
 const [categories, setCategories] = useState<BlogCategory[]>([])
 const [total, setTotal] = useState(0)
 const [hasMore, setHasMore] = useState(false)
 const [loading, setLoading] = useState(true)
 const [loadingMore, setLoadingMore] = useState(false)
 const [error, setError] = useState("")
 const [loadMoreError, setLoadMoreError] = useState("")
 const [input, setInput] = useState("")
 const [search, setSearch] = useState("")
 const [activeCategory, setActiveCategory] = useState<string | null>(null)
 const [sort, setSort] = useState<SortKey>("latest")
 const [view, setView] = useState<"grid" | "list">("grid")
 const pageRef = useRef(1)
 const abortRef = useRef<AbortController | null>(null)

 useEffect(() => {
  const t = setTimeout(() => { setSearch(input.trim()) }, 350)
  return () => clearTimeout(t)
 }, [input])

 useEffect(() => {
  fetch(withDataVersion("/api/blog-categories", dataVersion))
   .then((res) => res.json())
   .then((json) => { if (json.success) setCategories(json.data) })
   .catch(() => {})
 }, [dataVersion])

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
   if (search) params.set("search", search)
   if (activeCategory) params.set("category", activeCategory)
   if (sort === "popular") params.set("sort", "popular")
   params.set("published", "true")
   params.set("page", String(pageNum))
   params.set("limit", String(LIMIT))
   const res = await fetch(withDataVersion(`/api/blog?${params}`, dataVersion), { signal })
   const json = await res.json()
   if (signal.aborted) return
   if (json.success) {
    let data: BlogPost[] = json.data
    if (sort === "quick") {
     data = [...data].sort((a, b) => getReadingTimeMinutes(a.content) - getReadingTimeMinutes(b.content))
    }
    setPosts((prev) => (replace ? data : appendUnique(prev, data)))
    setTotal(json.pagination.total ?? 0)
    setHasMore(pageNum < (json.pagination.totalPages ?? 1))
    pageRef.current = pageNum
   } else if (replace) {
    setError(json.error || "Failed to fetch posts")
   } else {
    setLoadMoreError(json.error || "Failed to load more. Please retry.")
   }
  } catch {
   if (signal.aborted) return
   if (replace) setError("Failed to load blog posts.")
   else setLoadMoreError("Failed to load more. Please retry.")
  } finally {
   if (!signal.aborted) {
    if (replace) setLoading(false)
    else setLoadingMore(false)
   }
  }
 }, [search, activeCategory, sort, dataVersion])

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

 useEffect(() => {
  fetch(withDataVersion("/api/blog?sort=popular&published=true&limit=5", dataVersion))
   .then((res) => res.json())
   .then((json) => { if (json.success) setPopular(json.data) })
   .catch(() => {})
 }, [dataVersion])

 const isFiltered = Boolean(search || activeCategory)
 const featured = useMemo(
  () => (isFiltered || sort !== "latest" || posts.length === 0 ? undefined : posts[0]),
  [posts, isFiltered, sort]
 )
 const gridPosts = useMemo(
  () => filterValidItems(featured ? posts.slice(1) : posts),
  [posts, featured]
 )

 const tagCloud = useMemo(() => {
  const map = new Map<string, number>()
  posts.forEach((p) => p.tags?.split(",").forEach((t) => {
   const k = t.trim()
   if (k) map.set(k, (map.get(k) || 0) + 1)
  }))
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
 }, [posts])

 const toCard = (p: BlogPost) => ({
  ...p,
  readingTime: p.content ? getReadingTimeMinutes(p.content) : undefined,
  category: p.category && { ...p.category, icon: categories.find((c) => c.id === p.category?.id)?.icon },
 })

 const heading = categories.find((c) => c.slug === activeCategory)?.name ?? (search ? `“${search}”` : "Latest articles")
 const clearFilters = () => {
  setInput("")
  setActiveCategory(null)
 }

 return (
  <div className="cj-home cj-soft text-foreground">
   <div className="cj-container pb-16 pt-6 sm:pt-10">
    <header className="flex items-end justify-between gap-4">
     <div className="min-w-0">
      <h1 className="cj-title text-foreground">Guides and tips</h1>
      <p className="mt-1 max-w-2xl text-muted-foreground">Help with exams, careers, skills and money.</p>
     </div>
     <Link prefetch={false} href="/rss/blog" className="cj-btn cj-btn-outline shrink-0 !px-4">
      <Rss className="h-4 w-4" aria-hidden />
      RSS
     </Link>
    </header>

    <div className="mt-5">
     <ListSearchBar label="Search articles" search={input} onSearchChange={setInput} placeholder="Article, topic or tag" />
    </div>

    {categories.length > 0 && (
     <div role="group" aria-label="Topics" className="cj-scroll -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
      <button type="button" aria-pressed={!activeCategory} onClick={() => setActiveCategory(null)} className="cj-chip !h-11 shrink-0 !px-4 !text-sm">
       All topics
      </button>
      {categories.map((cat) => (
       <button
        key={cat.id}
        type="button"
        data-tint={cat.color ?? undefined}
        aria-pressed={cat.slug === activeCategory}
        onClick={() => setActiveCategory(cat.slug === activeCategory ? null : cat.slug)}
        className="cj-chip !h-11 shrink-0 !px-4 !text-sm"
       >
        <span className="cj-dot" aria-hidden />
        {cat.name}
       </button>
      ))}
     </div>
    )}

    {featured && (
     <section aria-label="Featured" className="mt-6 grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <BlogCard post={toCard(featured)} variant="lead" />
      {popular.length > 0 && <MostRead posts={popular} />}
     </section>
    )}

    <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
     <div className="min-w-0">
      <h2 className="cj-h2 break-words text-foreground">{heading}</h2>
      <p className="cj-small mt-0.5 text-muted-foreground" role="status">
       {loading ? "Loading articles" : `${total.toLocaleString("en-IN")} ${total === 1 ? "article" : "articles"}`}
      </p>
     </div>
     <div className="flex max-w-full items-center gap-2">
      <div role="group" aria-label="Sort articles" className="cj-scroll min-w-0 overflow-x-auto">
       <div className="cj-tabs">
        {SORTS.map((s) => (
         <button key={s.key} type="button" aria-pressed={sort === s.key} onClick={() => setSort(s.key)} className="cj-tab">
          {s.label}
         </button>
        ))}
       </div>
      </div>
      <button
       type="button"
       onClick={() => setView(view === "grid" ? "list" : "grid")}
       aria-label={view === "grid" ? "Show as a list" : "Show as a grid"}
       title={view === "grid" ? "Show as a list" : "Show as a grid"}
       className="cj-icon-btn shrink-0 max-sm:!hidden"
      >
       {view === "grid" ? <Rows3 className="h-5 w-5" aria-hidden /> : <LayoutGrid className="h-5 w-5" aria-hidden />}
      </button>
     </div>
    </div>

    {loading ? (
     <div className={GRID}>
      {Array.from({ length: 6 }).map((_, i) => (
       <BlogCardSkeleton key={i} />
      ))}
     </div>
    ) : error ? (
     <ListMessage icon={TriangleAlert} title="We couldn't load the articles" text={error}>
      <button type="button" onClick={retryInitial} className="cj-btn cj-btn-primary">
       Try again
      </button>
     </ListMessage>
    ) : gridPosts.length === 0 && !featured ? (
     <ListMessage icon={SearchX} title="No articles found" text={isFiltered ? "Try another word or topic." : "There is nothing here right now. Please check again later."}>
      {isFiltered && (
       <button type="button" onClick={clearFilters} className="cj-btn cj-btn-primary">
        Clear filters
       </button>
      )}
     </ListMessage>
    ) : (
     <>
      <ul className={view === "grid" ? GRID : "grid gap-3 sm:gap-4"}>
       <InlineAds>
        {gridPosts.map((post) => (
         <li key={post.id} className="min-w-0">
          <BlogCard post={toCard(post)} variant={view === "grid" ? "card" : "row"} />
         </li>
        ))}
       </InlineAds>
      </ul>
      {/* The shared footer keeps square buttons on other pages; round them here. */}
      <div className="[&_button]:rounded-full [&_button]:border">
       <InfiniteListFooter
        sentinelRef={sentinelRef}
        hasMore={hasMore}
        loadingMore={loadingMore}
        loadMoreError={loadMoreError}
        onLoadMore={loadMore}
        onRetry={loadMore}
        loadedCount={posts.length}
        total={total}
        label={total === 1 ? "article" : "articles"}
       />
      </div>
     </>
    )}

    {tagCloud.length > 0 && (
     <nav aria-label="Popular tags" className="mt-12 border-t border-[var(--cj-border)] pt-8">
      <h2 className="cj-h3 text-foreground">Popular tags</h2>
      <div className="mt-3 flex flex-wrap gap-2">
       {tagCloud.map(([tag]) => (
        <Link prefetch={false} key={tag} href={`/blog/tag/${tag.toLowerCase().replace(/\s+/g, "-")}`} className="cj-chip">
         {tag}
        </Link>
       ))}
      </div>
     </nav>
    )}
   </div>
  </div>
 )
}

function MostRead({ posts }: { posts: BlogPost[] }) {
 return (
  <div className="cj-card p-2">
   <h2 className="cj-h3 px-3 pb-1 pt-3 text-foreground">Most read</h2>
   <ol>
    {filterValidItems(posts).slice(0, 5).map((p, i) => (
     <li key={p.id}>
      <Link prefetch={false} href={`/blog/${p.slug}`} className="cj-row flex items-start gap-3 px-3 py-2.5">
       <span className="w-4 shrink-0 font-semibold tabular-nums text-muted-foreground" aria-hidden>
        {i + 1}
       </span>
       <span className="min-w-0">
        <span className="line-clamp-2 font-semibold leading-snug text-foreground">{cleanTitle(p.title)}</span>
        <span className="cj-small mt-0.5 block text-muted-foreground">{formatCompact(p.views)} views</span>
       </span>
      </Link>
     </li>
    ))}
   </ol>
  </div>
 )
}
