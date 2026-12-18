"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Award,
  Bell,
  Clock,
  CornerDownLeft,
  CreditCard,
  Landmark,
  Loader2,
  Search,
  SearchX,
  TrendingUp,
  X,
} from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import { POPULAR_SEARCHES, OPEN_SEARCH_EVENT } from "@/lib/search-constants"
import { SEARCH_KIND_META, type SearchHit, type SearchKind, type SearchResponse } from "@/lib/search-types"
import { clearRecentSearches, loadRecentSearches, saveRecentSearch } from "@/lib/recent-searches"
import { Highlight, KIND_STYLE } from "@/components/search/search-kinds"
import "@/app/landing.css"

/**
 * Quick search: a command palette opened from the header (or Ctrl K).
 * Uses the same engine, sections, colours and recent searches as /search,
 * and hands over to that page for the full list.
 */

const SECTIONS: { label: string; value: SearchKind | null }[] = [
  { label: "All", value: null },
  { label: "Govt jobs", value: "job" },
  { label: "Private jobs", value: "private_job" },
  { label: "Results", value: "result" },
  { label: "Admit cards", value: "admit_card" },
  { label: "Answer keys", value: "answer_key" },
]

const QUICK_LINKS = [
  { label: "Government jobs", href: "/jobs", icon: Landmark, tint: "blue" },
  { label: "Private jobs", href: "/private-jobs", icon: Building2, tint: "violet" },
  { label: "Results", href: "/results", icon: Award, tint: "green" },
  { label: "Admit cards", href: "/admit-cards", icon: CreditCard, tint: "amber" },
  { label: "Exam calendar", href: "/exam-calendar", icon: CalendarDays, tint: "amber" },
  { label: "Notifications", href: "/notifications", icon: Bell, tint: "rose" },
] as const

type Item =
  | { kind: "recent"; id: string; text: string }
  | { kind: "link"; id: string; link: (typeof QUICK_LINKS)[number] }
  | { kind: "hit"; id: string; hit: SearchHit }
  | { kind: "all"; id: string }

// A query handed over by a trigger (hero chip, header pill); read once on open.
let pendingSearchQuery = ""

export function setPendingSearchQuery(q: string) {
  pendingSearchQuery = q
}

function SearchPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const listRef = React.useRef<HTMLDivElement>(null)
  const [query, setQuery] = React.useState(() => pendingSearchQuery)
  const [section, setSection] = React.useState<SearchKind | null>(null)
  const [data, setData] = React.useState<SearchResponse | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState(false)
  const [active, setActive] = React.useState(0)
  const [recent, setRecent] = React.useState<string[]>([])
  const [trending, setTrending] = React.useState<string[]>([])

  const q = query.trim()
  const searching = q.length >= 2

  React.useEffect(() => {
    setPendingSearchQuery("")
    setRecent(loadRecentSearches())
    fetch("/api/search/trending")
      .then((r) => r.json())
      .then((j) => setTrending(Array.isArray(j.terms) ? j.terms : []))
      .catch(() => {})
  }, [])

  // Live results, a moment after typing stops.
  React.useEffect(() => {
    if (!searching) {
      setData(null)
      setError(false)
      setLoading(false)
      return
    }
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      setLoading(true)
      setError(false)
      const params = new URLSearchParams({ q, limit: "6" })
      if (section) params.set("type", section)
      fetch(`/api/search/advanced?${params}`, { signal: ctrl.signal })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status))
          return r.json()
        })
        .then((j: SearchResponse) => {
          setData(j)
          setActive(0)
        })
        .catch((e) => {
          if (e?.name !== "AbortError") setError(true)
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false)
        })
    }, 220)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q, section, searching])

  const popular = trending.length ? trending : [...POPULAR_SEARCHES]

  // Everything the arrow keys can reach, in screen order.
  const items: Item[] = React.useMemo(() => {
    if (!searching) {
      return [
        ...recent.slice(0, 5).map((text) => ({ kind: "recent" as const, id: `recent-${text}`, text })),
        ...QUICK_LINKS.map((link) => ({ kind: "link" as const, id: `link-${link.href}`, link })),
      ]
    }
    const hits = (data?.hits ?? []).map((hit) => ({ kind: "hit" as const, id: `hit-${hit.kind}-${hit.id}`, hit }))
    return [...hits, { kind: "all" as const, id: "all" }]
  }, [searching, recent, data])

  const safeActive = Math.min(active, items.length - 1)

  React.useEffect(() => {
    listRef.current?.querySelector(`[data-index="${safeActive}"]`)?.scrollIntoView({ block: "nearest" })
  }, [safeActive])

  const go = (href: string) => {
    onClose()
    if (href.startsWith("/browse")) window.open(href, "_blank", "noopener,noreferrer")
    else router.push(href)
  }

  const fullSearchHref = () => {
    const params = new URLSearchParams({ q })
    if (section) params.set("type", section)
    return `/search?${params}`
  }

  const choose = (item: Item) => {
    if (item.kind === "recent") {
      setQuery(item.text)
      inputRef.current?.focus()
      return
    }
    if (searching) setRecent(saveRecentSearch(q))
    if (item.kind === "link") go(item.link.href)
    else if (item.kind === "hit") go(item.hit.href)
    else go(fullSearchHref())
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      if (!items.length) return
      const n = items.length
      setActive((i) => (e.key === "ArrowDown" ? (Math.min(i, n - 1) + 1) % n : (Math.min(i, n - 1) - 1 + n) % n))
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (searching && (loading || !data)) go(fullSearchHref())
      else if (items[safeActive]) choose(items[safeActive])
    }
  }

  const hitCount = data?.hits.length ?? 0

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDown={onKeyDown}>
      {/* ── Input ── */}
      <div className="flex items-center gap-3 border-b border-[var(--cj-border)] px-4 sm:px-5">
        {loading ? (
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <input
          ref={inputRef}
          autoFocus
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          placeholder="Search jobs, results, admit cards…"
          aria-label="Search ChayanJobs"
          role="combobox"
          aria-expanded
          aria-controls="qs-list"
          aria-autocomplete="list"
          aria-activedescendant={items.length ? `qs-${safeActive}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          className="h-16 min-w-0 flex-1 bg-transparent text-[1.0625rem] text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("")
              inputRef.current?.focus()
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--cj-surface-2)] hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
        <DialogPrimitive.Close className="hidden h-7 shrink-0 items-center rounded-md border border-[var(--cj-border-strong)] px-2 text-xs font-medium text-muted-foreground hover:text-foreground sm:inline-flex">
          Esc
        </DialogPrimitive.Close>
        <DialogPrimitive.Close className="shrink-0 text-sm font-semibold text-foreground sm:hidden">Cancel</DialogPrimitive.Close>
      </div>

      {/* ── Sections ── */}
      <div role="group" aria-label="Search in" className="cj-scroll flex gap-1.5 overflow-x-auto border-b border-[var(--cj-border)] px-4 py-2.5 sm:px-5">
        {SECTIONS.map((s) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={section === s.value}
            onClick={() => {
              setSection(s.value)
              inputRef.current?.focus()
            }}
            className="cj-chip !h-8 shrink-0 !px-3 !text-xs"
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* ── Body ── */}
      <div ref={listRef} id="qs-list" role="listbox" aria-label={searching ? "Results" : "Suggestions"} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:max-h-[min(60vh,520px)]">
        {!searching ? (
          <>
            {recent.length > 0 && (
              <div role="group" aria-labelledby="qs-recent">
                <div className="flex items-center justify-between px-3 pb-1 pt-2">
                  <p id="qs-recent" className="text-xs font-semibold text-muted-foreground">Recent</p>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearches()
                      setRecent([])
                      inputRef.current?.focus()
                    }}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Clear
                  </button>
                </div>
                {items.map((item, i) =>
                  item.kind === "recent" ? (
                    <Option key={item.id} index={i} active={safeActive === i} onHover={setActive} onChoose={() => choose(item)}>
                      <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-[0.9375rem] text-foreground">{item.text}</span>
                    </Option>
                  ) : null
                )}
              </div>
            )}

            <div role="group" aria-labelledby="qs-go" className={cn(recent.length > 0 && "mt-1 border-t border-[var(--cj-border)] pt-1")}>
              <p id="qs-go" className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">Go to</p>
              <div className="grid sm:grid-cols-2">
                {items.map((item, i) =>
                  item.kind === "link" ? (
                    <Option key={item.id} index={i} active={safeActive === i} onHover={setActive} onChoose={() => choose(item)}>
                      <span data-tint={item.link.tint} className="cj-tint flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border" aria-hidden>
                        <item.link.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium text-foreground">{item.link.label}</span>
                    </Option>
                  ) : null
                )}
              </div>
            </div>

            {popular.length > 0 && (
              <div className="mt-1 border-t border-[var(--cj-border)] px-3 pb-2 pt-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden /> Popular searches
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {popular.slice(0, 6).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setQuery(t)
                        inputRef.current?.focus()
                      }}
                      className="cj-chip !h-8 !px-3 !text-xs"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : error ? (
          <div className="px-6 py-10 text-center">
            <p className="cj-h3">Search is not responding</p>
            <p className="mt-1 text-sm text-muted-foreground">Press Enter to try the full search page.</p>
          </div>
        ) : !data ? (
          <div className="space-y-1 p-1" aria-hidden>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-2 py-2.5">
                <span className="cj-skel h-9 w-9 shrink-0 !rounded-[10px]" />
                <span className="flex-1 space-y-2">
                  <span className="cj-skel block h-3.5 w-3/4" />
                  <span className="cj-skel block h-3 w-1/3" />
                </span>
              </div>
            ))}
          </div>
        ) : (
          <>
            {hitCount === 0 && (
              <div className="px-6 pb-4 pt-8 text-center" role="presentation">
                <span className="cj-tile mx-auto h-11 w-11"><SearchX className="h-5 w-5" aria-hidden /></span>
                <p className="mt-3 font-semibold text-foreground">No quick matches for “{q}”</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {section ? "Try All sections, or search the whole site." : "Check the spelling, or search the whole site."}
                </p>
              </div>
            )}
            <div className={cn(loading && "opacity-60 transition-opacity")}>
              {items.map((item, i) => {
                if (item.kind === "hit") {
                  const { icon: Icon, tint } = KIND_STYLE[item.hit.kind]
                  const meta = [SEARCH_KIND_META[item.hit.kind].singular, item.hit.subtitle].filter(Boolean).join(" · ")
                  return (
                    <Option key={item.id} index={i} active={safeActive === i} onHover={setActive} onChoose={() => choose(item)}>
                      <span data-tint={tint} className="cj-tint flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border" aria-hidden>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.9375rem] font-medium text-foreground">
                          <Highlight text={item.hit.title} tokens={data.tokens} />
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {meta}
                          {item.hit.lastDate && item.hit.state !== "closed" ? ` · Last date ${formatDate(item.hit.lastDate)}` : ""}
                        </span>
                      </span>
                      {item.hit.state === "closing" && <span className="cj-badge cj-badge-urgent shrink-0">Closing soon</span>}
                      {safeActive === i && <CornerDownLeft className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" aria-hidden />}
                    </Option>
                  )
                }
                if (item.kind === "all") {
                  return (
                    <Option key={item.id} index={i} active={safeActive === i} onHover={setActive} onChoose={() => choose(item)} className={cn(hitCount > 0 && "mt-1")}>
                      <span className="cj-tile h-9 w-9 !rounded-[10px]" aria-hidden>
                        <Search className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium text-foreground">
                        See all results for “{q}”
                        {data.total > hitCount && <span className="font-normal text-muted-foreground"> · {data.total.toLocaleString("en-IN")}</span>}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Option>
                  )
                }
                return null
              })}
            </div>
          </>
        )}
      </div>

      {/* ── Keys ── */}
      <div className="hidden items-center gap-4 border-t border-[var(--cj-border)] px-5 py-2.5 text-xs text-muted-foreground sm:flex">
        <span className="flex items-center gap-1.5"><Key>↑</Key><Key>↓</Key> to move</span>
        <span className="flex items-center gap-1.5"><Key>↵</Key> to open</span>
        <span className="flex items-center gap-1.5"><Key>Esc</Key> to close</span>
        <span className="ml-auto" aria-live="polite">
          {searching && data && !loading ? `${data.total.toLocaleString("en-IN")} ${data.total === 1 ? "result" : "results"}` : ""}
        </span>
      </div>
    </div>
  )
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-[var(--cj-border-strong)] bg-[var(--cj-surface)] px-1 font-sans text-[0.6875rem] font-medium">
      {children}
    </kbd>
  )
}

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[rgb(20_16_12/0.5)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            "cj-home fixed inset-0 z-50 flex h-[100dvh] flex-col pt-[env(safe-area-inset-top)] sm:pt-0 bg-[var(--cj-surface)] text-foreground outline-none",
            "sm:inset-auto sm:left-1/2 sm:top-[12vh] sm:h-auto sm:max-h-[76vh] sm:w-[calc(100%-2rem)] sm:max-w-[640px] sm:-translate-x-1/2 sm:overflow-hidden sm:rounded-[20px] sm:border sm:border-[var(--cj-border)] sm:shadow-[0_32px_64px_-24px_rgb(0_0_0/0.45)]",
            "duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 sm:data-[state=open]:zoom-in-[0.98] sm:data-[state=closed]:zoom-out-[0.98] sm:data-[state=open]:slide-in-from-top-2"
          )}
        >
          <DialogPrimitive.Title className="sr-only">Search ChayanJobs</DialogPrimitive.Title>
          {open && <SearchPalette onClose={() => onOpenChange(false)} />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function useSearchDialog() {
  const [open, setOpen] = React.useState(false)

  const openWithQuery = React.useCallback((q: string) => {
    setPendingSearchQuery(q)
    setOpen(true)
  }, [])

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    const onRequest = (e: Event) => {
      setPendingSearchQuery((e as CustomEvent<string>).detail ?? "")
      setOpen(true)
    }
    document.addEventListener("keydown", down)
    window.addEventListener(OPEN_SEARCH_EVENT, onRequest)
    return () => {
      document.removeEventListener("keydown", down)
      window.removeEventListener(OPEN_SEARCH_EVENT, onRequest)
    }
  }, [])

  return { open, setOpen, openWithQuery }
}

function Option({ index, active, onHover, onChoose, className, children }: { index: number; active: boolean; onHover: (i: number) => void; onChoose: () => void; className?: string; children: React.ReactNode }) {
  return (
    <div
      id={`qs-${index}`}
      role="option"
      aria-selected={active}
      data-index={index}
      onMouseMove={() => onHover(index)}
      onClick={onChoose}
      className={cn("flex w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 text-left", active && "bg-[var(--cj-surface-2)]", className)}
    >
      {children}
    </div>
  )
}
