"use client"

import { useState, useMemo, useCallback } from "react"
import Link from "next/link"
import { ArrowUpRight, BellOff } from "lucide-react"
import { cleanTitle } from "@/lib/card-helpers"
import { cn, formatCompact, formatDate, truncate } from "@/lib/utils"
import { ListSearchBar } from "@/components/listing/ListFilters"
import { ListMessage } from "@/components/listing/ListMessage"
import { KindTile } from "@/components/updates/KindTile"
import { notificationKind } from "@/components/updates/kinds"
import { useMarkNoticesSeen } from "@/hooks/useUnseenNotices"
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll"
import { InfiniteListFooter } from "@/components/ui/infinite-list-footer"
import { SmartExternalLink } from "@/components/shared/SmartExternalLink"
import { useDataVersion, withDataVersion } from "@/components/providers/DataVersion"

function recordView(id: string) {
 fetch(`/api/notifications/${id}/view`, { method: "POST" }).catch(() => {})
}

interface Notification {
 id: string
 title: string
 slug: string
 content: string | null
 type: string | null
 officialUrl: string | null
 href: string | null
 isTrending: boolean
 views: number
 createdAt: string
 category: { id: string; name: string; slug: string }
}

interface Category {
 id: string
 name: string
 slug: string
}

interface NotificationsClientProps {
 notifications: Notification[]
 categories: Category[]
}

type FilterType = "all" | "trending" | "category"

export function NotificationsClient({ notifications: initialNotifications, categories }: NotificationsClientProps) {
 const dataVersion = useDataVersion()
 useMarkNoticesSeen(initialNotifications[0]?.createdAt)
 const [notifications, setNotifications] = useState(initialNotifications)
 const [search, setSearch] = useState("")
 const [filter, setFilter] = useState<FilterType>("all")
 const [selectedCategory, setSelectedCategory] = useState("")
 const [page, setPage] = useState(1)
 const [isLoadingMore, setIsLoadingMore] = useState(false)
 const [hasMore, setHasMore] = useState(initialNotifications.length >= 20)
 const [loadMoreError, setLoadMoreError] = useState("")
 const perPage = 10

 const filteredNotifications = useMemo(() => {
  let result = [...notifications]

  if (filter === "trending") {
   result = result.filter((n) => n.isTrending)
  }

  if (filter === "category" && selectedCategory) {
   result = result.filter((n) => n.category.id === selectedCategory)
  }

  if (search) {
   const q = search.toLowerCase()
   result = result.filter(
    (n) =>
     n.title.toLowerCase().includes(q) ||
     n.category.name.toLowerCase().includes(q) ||
     (n.content && n.content.toLowerCase().includes(q))
   )
  }

  return result
 }, [notifications, filter, selectedCategory, search])

 const paginatedNotifications = filteredNotifications.slice(0, page * perPage)
 const hasMoreFiltered = filteredNotifications.length > paginatedNotifications.length

 const loadMore = useCallback(async () => {
  if (isLoadingMore) return
  // More locally-filtered items to reveal - no network needed.
  if (hasMoreFiltered) {
   setPage((p) => p + 1)
   return
  }
  if (!hasMore) return
  setIsLoadingMore(true)
  setLoadMoreError("")
  try {
   const serverPage = Math.floor(notifications.length / 10) + 1
   const res = await fetch(withDataVersion(`/api/notifications?page=${serverPage}&limit=10`, dataVersion))
   if (res.ok) {
    const json = await res.json()
    if (json.success && json.data.length > 0) {
     setNotifications((prev) => {
      const existing = new Set(prev.map((n) => n.id))
      const newItems = json.data.filter((n: Notification) => !existing.has(n.id))
      return [...prev, ...newItems]
     })
     setPage((p) => p + 1)
     setHasMore(json.data.length >= 10)
    } else {
     setHasMore(false)
    }
   } else {
    setLoadMoreError("Failed to load more. Please retry.")
   }
  } catch {
   setLoadMoreError("Failed to load more. Please retry.")
  } finally {
   setIsLoadingMore(false)
  }
 }, [isLoadingMore, hasMoreFiltered, hasMore, notifications.length, dataVersion])

 // Amazon-style: auto-reveal next batch on scroll, button stays as fallback.
 const sentinelRef = useInfiniteScroll({
  hasMore: hasMore || hasMoreFiltered,
  isLoading: isLoadingMore,
  onLoadMore: loadMore,
 })

 const filters = [
  { key: "all", label: "All", active: filter === "all", select: () => { setFilter("all"); setSelectedCategory("") } },
  { key: "trending", label: "Important", active: filter === "trending", select: () => { setFilter("trending"); setSelectedCategory("") } },
  ...categories.map((cat) => ({
   key: cat.id,
   label: cat.name,
   active: filter === "category" && selectedCategory === cat.id,
   select: () => { setFilter("category"); setSelectedCategory(cat.id) },
  })),
 ]
 const filtered = filter !== "all" || search !== ""
 const clearFilters = () => {
  setFilter("all")
  setSelectedCategory("")
  setSearch("")
 }

 return (
  <div className="cj-home cj-soft text-foreground">
   <div className="cj-container !max-w-4xl pb-16 pt-6 sm:pt-10">
    <h1 className="cj-title text-foreground">Notifications</h1>
    <p className="mt-1 text-muted-foreground">Official notices and updates, newest first.</p>

    <div className="mt-5">
     <ListSearchBar label="Search notifications" search={search} onSearchChange={setSearch} placeholder="Exam, department or topic" />
    </div>

    <div role="group" aria-label="Filter notifications" className="cj-scroll -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
     {filters.map((f) => (
      <button key={f.key} type="button" aria-pressed={f.active} onClick={f.select} className="cj-chip !h-11 shrink-0 !px-4 !text-sm">
       {f.label}
      </button>
     ))}
    </div>

    <p className="mb-3 mt-5 text-muted-foreground" role="status">
     <span className="font-semibold tabular-nums text-foreground">
      {filteredNotifications.length}
      {hasMore ? "+" : ""}
     </span>{" "}
     {filteredNotifications.length === 1 && !hasMore ? "notification" : "notifications"}
    </p>

    {paginatedNotifications.length === 0 ? (
     <ListMessage icon={BellOff} title="No notifications found" text={filtered ? "Try another word or filter." : "There is nothing here right now. Please check again later."}>
      {filtered && (
       <button type="button" onClick={clearFilters} className="cj-btn cj-btn-primary">
        Clear filters
       </button>
      )}
     </ListMessage>
    ) : (
     <ul className="cj-card divide-y divide-[var(--cj-border)] overflow-hidden">
      {paginatedNotifications.map((notification) => (
       <li key={notification.id} onClick={() => recordView(notification.id)}>
        <NotificationRow notification={notification} />
       </li>
      ))}
     </ul>
    )}

    {(hasMore || hasMoreFiltered) && (
     // The shared footer keeps square buttons on other pages; round them here.
     <div className="[&_button]:rounded-full [&_button]:border">
      <InfiniteListFooter
       sentinelRef={sentinelRef}
       hasMore={hasMore || hasMoreFiltered}
       loadingMore={isLoadingMore}
       loadMoreError={loadMoreError}
       onLoadMore={loadMore}
       onRetry={loadMore}
       loadedCount={paginatedNotifications.length}
       total={filteredNotifications.length}
       label="notifications"
      />
     </div>
    )}
   </div>
  </div>
 )
}

function NotificationRow({ notification: n }: { notification: Notification }) {
 const title = cleanTitle(n.title)
 return (
  <article className={cn("relative flex gap-3.5 p-4 sm:gap-4 sm:p-5", n.href && "transition-colors hover:bg-[var(--cj-surface-2)]")}>
   <KindTile kind={notificationKind(n.type)} className="!h-11 !w-11 [&_svg]:!h-5 [&_svg]:!w-5" />
   <div className="min-w-0 flex-1">
    <div className="flex items-start justify-between gap-3">
     <h2 className="cj-h3 min-w-0 break-words text-foreground">
      {n.href ? (
       <Link prefetch={false} href={n.href} className="outline-none after:absolute after:inset-0 focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--color-focus)]">
        {title}
       </Link>
      ) : (
       title
      )}
     </h2>
     {n.isTrending && <span className="cj-badge cj-badge-urgent shrink-0">Important</span>}
    </div>
    {n.content && <p className="mt-1 break-words text-muted-foreground">{truncate(n.content, 200)}</p>}
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
     <p className="cj-small text-muted-foreground">{[n.category.name, formatDate(n.createdAt, "d MMM yyyy"), `${formatCompact(n.views)} views`].join(" · ")}</p>
     {n.officialUrl && (
      // Above the stretched link so it stays clickable.
      <SmartExternalLink href={n.officialUrl} linkTitle={title} className="cj-link relative z-10 min-h-9">
       Official notice
       <ArrowUpRight className="h-4 w-4" aria-hidden />
      </SmartExternalLink>
     )}
    </div>
   </div>
  </article>
 )
}
