"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { Loader2, SearchX, TriangleAlert } from "lucide-react"
import { InlineAds } from "@/components/ads/InlineAds"
import { ActiveFilters, ListFilterBar, ListSearchBar, PillSelect } from "@/components/listing/ListFilters"
import { ListMessage } from "@/components/listing/ListMessage"
import type { ActiveFilterChip, FilterControl, QuickFilter, SortOption } from "@/components/listing/types"
import { InfiniteListFooter } from "@/components/ui/infinite-list-footer"
import { UpdateRowSkeleton } from "@/components/updates/UpdateRow"
import type { useInfiniteListing } from "@/hooks/useInfiniteListing"
import type { DocKind } from "@/lib/doc-state"

/** The exam-update lists, one tap apart. */
const LISTS: { kind: DocKind; href: string; label: string }[] = [
  { kind: "result", href: "/results", label: "Results" },
  { kind: "admit-card", href: "/admit-cards", label: "Admit cards" },
  { kind: "answer-key", href: "/answer-keys", label: "Answer keys" },
  { kind: "admission", href: "/admissions", label: "Admissions" },
  { kind: "syllabus", href: "/syllabus", label: "Syllabus" },
]

type Listing = Omit<ReturnType<typeof useInfiniteListing>, "items">

interface UpdateListingProps {
  kind: DocKind
  title: string
  intro: string
  noun: { one: string; many: string }
  /** Button that opens this list's helper, such as a checklist. */
  helper: ReactNode
  search: { value: string; onChange: (value: string) => void; placeholder: string }
  controls: FilterControl[]
  toggles: QuickFilter[]
  activeFilters: ActiveFilterChip[]
  onClear: () => void
  sort: { value: string; options: SortOption[]; onChange: (value: string) => void }
  listing: Listing
  /** How many rows are in `children`. */
  count: number
  children: ReactNode
}

/** On phones the tabs scroll sideways: start with the current one in the middle. */
function showActiveTab(tab: HTMLAnchorElement | null) {
  const strip = tab?.closest("nav")
  if (!tab || !strip) return
  const tabBox = tab.getBoundingClientRect()
  const stripBox = strip.getBoundingClientRect()
  strip.scrollLeft += tabBox.left + tabBox.width / 2 - (stripBox.left + stripBox.width / 2)
}

/** Page shell shared by results, admit cards, answer keys, admissions and syllabus. */
export function UpdateListing({ kind, title, intro, noun, helper, search, controls, toggles, activeFilters, onClear, sort, listing, count, children }: UpdateListingProps) {
  const { total, hasMore, loading, refreshing, loadingMore, error, loadMoreError, loadMore, retry, sentinelRef } = listing
  const loadingFirst = loading && count === 0
  const grid = "grid gap-3 sm:gap-4 lg:grid-cols-2"

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container pb-16 pt-6 sm:pt-10">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="cj-title text-foreground">{title}</h1>
            <p className="mt-1 max-w-2xl text-muted-foreground">{intro}</p>
          </div>
          <div className="shrink-0">{helper}</div>
        </header>

        <div className="mt-5 grid gap-3 xl:grid-cols-[auto_minmax(0,1fr)] xl:items-center">
          <nav aria-label="Exam updates" className="cj-scroll -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <div className="cj-tabs">
              {LISTS.map((l) => (
                <Link key={l.kind} href={l.href} ref={l.kind === kind ? showActiveTab : undefined} aria-current={l.kind === kind ? "page" : undefined} className="cj-tab">
                  {l.label}
                </Link>
              ))}
            </div>
          </nav>
          <ListSearchBar label={`Search ${noun.many}`} search={search.value} onSearchChange={search.onChange} placeholder={search.placeholder} />
        </div>

        <div className="mt-3">
          <ListFilterBar
            controls={controls}
            barIds={["category", "department", "posted"]}
            toggles={toggles}
            barToggles={2}
            activeCount={activeFilters.length}
            total={total}
            noun={noun}
            onClear={onClear}
          />
          <ActiveFilters filters={activeFilters} onClearAll={onClear} />
        </div>

        <div className="mb-3 mt-4 flex items-center justify-between gap-3 sm:mt-6">
          <p className="flex items-center gap-2 text-muted-foreground" role="status">
            {loadingFirst ? (
              `Loading ${noun.many}`
            ) : (
              <span>
                <span className="font-semibold tabular-nums text-foreground">{total.toLocaleString("en-IN")}</span> {total === 1 ? noun.one : noun.many}
              </span>
            )}
            {refreshing && <Loader2 className="h-4 w-4 animate-spin" aria-label="Updating" />}
          </p>
          <PillSelect compact control={{ kind: "select", id: "sort", label: "Sort by", ...sort }} />
        </div>

        {loadingFirst ? (
          <div className={grid}>
            {Array.from({ length: 6 }).map((_, i) => (
              <UpdateRowSkeleton key={i} />
            ))}
          </div>
        ) : error && count === 0 ? (
          <ListMessage icon={TriangleAlert} title={`We couldn't load the ${noun.many}`} text={error}>
            <button type="button" onClick={retry} className="cj-btn cj-btn-primary">
              Try again
            </button>
          </ListMessage>
        ) : count === 0 ? (
          <ListMessage
            icon={SearchX}
            title={`No ${noun.many} found`}
            text={activeFilters.length > 0 ? "Try removing a filter or searching for something broader." : "There is nothing here right now. Please check again later."}
          >
            {activeFilters.length > 0 && (
              <button type="button" onClick={onClear} className="cj-btn cj-btn-primary">
                Clear filters
              </button>
            )}
          </ListMessage>
        ) : (
          <>
            <ul className={grid} aria-label={title}>
              <InlineAds>{children}</InlineAds>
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
                loadedCount={count}
                total={total}
                label={total === 1 ? noun.one : noun.many}
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Shown while the list's own code loads. */
export function UpdateListingFallback({ title }: { title: string }) {
  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container pb-16 pt-6 sm:pt-10" role="status" aria-label={`Loading ${title.toLowerCase()}`}>
        <h1 className="cj-title text-foreground">{title}</h1>
        <div className="cj-skel mt-6 h-12 w-full !rounded-full" />
        <div className="mt-8 grid gap-3 sm:gap-4 lg:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <UpdateRowSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  )
}
