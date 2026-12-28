"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  ArrowUpRight, CalendarClock, ChevronDown, Clock, ExternalLink, FileDown, FileText, Globe, Loader2, MapPin, RotateCw, Search, SearchX, TrendingUp, Users, Wallet, X,
} from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import { buildBrowseUrl, looksLikeUrl, normalizeExternalUrl, getExternalHostname } from "@/lib/apply-room"
import {
  SEARCH_KINDS, SEARCH_KIND_META,
  type SearchAction, type SearchHit, type SearchKind, type SearchResponse, type SearchSort,
} from "@/lib/search-types"
import { clearRecentSearches, loadRecentSearches, saveRecentSearch } from "@/lib/recent-searches"
import { InlineAds } from "@/components/ads/InlineAds"
import { Highlight, KIND_STYLE as KIND } from "@/components/search/search-kinds"
import "@/app/landing.css"

const ACTION_ICON: Record<SearchAction["kind"], React.ElementType> = {
  apply: ExternalLink, open: ArrowUpRight, pdf: FileDown, website: Globe,
}
const SORTS: { value: SearchSort; label: string }[] = [
  { value: "relevance", label: "Best match" },
  { value: "latest", label: "Newest first" },
  { value: "deadline", label: "Closing soonest" },
]
const WITHIN = [
  { value: "", label: "Any time" }, { value: "1", label: "Past 24 hours" },
  { value: "7", label: "Past week" }, { value: "30", label: "Past month" }, { value: "90", label: "Past 3 months" },
]
const PAGE_SIZE = "12"

function StateBadge({ hit }: { hit: SearchHit }) {
  if (!hit.state) return null
  const days = hit.lastDate ? Math.ceil((+new Date(hit.lastDate) - Date.now()) / 86_400_000) : null
  if (hit.state === "closed") return <span className="cj-badge">Closed</span>
  if (hit.state === "upcoming") return <span className="cj-badge">Upcoming</span>
  if (hit.state === "closing")
    return <span className="cj-badge cj-badge-urgent">{days != null && days >= 0 ? (days === 0 ? "Closes today" : `Closes in ${days}d`) : "Closing soon"}</span>
  return <span className="cj-badge cj-badge-good">{days != null && days >= 0 ? `Open · ${days}d left` : "Open"}</span>
}

function searchParamsFor(q: string, opts: { type: SearchKind | null; sort: SearchSort; within: string; openOnly: boolean; page?: number }) {
  const params = new URLSearchParams({ q, limit: PAGE_SIZE, sort: opts.sort })
  if (opts.type) params.set("type", opts.type)
  if (opts.within) params.set("within", opts.within)
  if (opts.openOnly) params.set("open", "1")
  if (opts.page && opts.page > 1) params.set("page", String(opts.page))
  return params
}

export function SearchClient() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()

  const urlQ = sp.get("q") ?? ""
  const type = (SEARCH_KINDS as string[]).includes(sp.get("type") ?? "") ? (sp.get("type") as SearchKind) : null
  const sort = (["latest", "deadline"].includes(sp.get("sort") ?? "") ? sp.get("sort") : "relevance") as SearchSort
  const within = WITHIN.some((w) => w.value === sp.get("within")) ? sp.get("within")! : ""
  const openOnly = sp.get("open") === "1"

  const [input, setInput] = React.useState(urlQ)
  const [focused, setFocused] = React.useState(false)
  const [activeSuggestion, setActiveSuggestion] = React.useState(-1)
  const [data, setData] = React.useState<SearchResponse | null>(null)
  const [extra, setExtra] = React.useState<SearchHit[]>([])
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [more, setMore] = React.useState(false)
  const [error, setError] = React.useState(false)
  const [retry, setRetry] = React.useState(0)
  const [recent, setRecent] = React.useState<string[]>([])
  const [trending, setTrending] = React.useState<string[]>([])
  const inputRef = React.useRef<HTMLInputElement>(null)

  const update = React.useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString())
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      const qs = next.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [sp, router, pathname]
  )

  // Keep the box in step when the address changes ?q (back button, header search).
  React.useEffect(() => { setInput(urlQ) }, [urlQ])
  React.useEffect(() => {
    setRecent(loadRecentSearches())
    fetch("/api/search/trending").then((r) => r.json()).then((j) => setTrending(j.terms ?? [])).catch(() => {})
  }, [])

  // "/" jumps to the box. Ctrl K is left to the header's quick search.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === "/" && !el.isContentEditable && !["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Live search: the address follows the box after a short pause.
  React.useEffect(() => {
    if (input.trim() === urlQ.trim()) return
    const t = setTimeout(() => update({ q: input.trim() || null }), 350)
    return () => clearTimeout(t)
  }, [input, urlQ, update])

  const key = `${urlQ}|${type}|${sort}|${within}|${openOnly}|${retry}`
  React.useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true); setError(false); setPage(1); setExtra([])
    fetch(`/api/search/advanced?${searchParamsFor(urlQ, { type, sort, within, openOnly })}`, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() })
      .then((j: SearchResponse) => {
        setData(j)
        if (urlQ.trim().length > 1) setRecent(saveRecentSearch(urlQ))
      })
      .catch((e) => { if (e?.name !== "AbortError") { setError(true); setData(null) } })
      .finally(() => { if (!ctrl.signal.aborted) setLoading(false) })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const loadMore = async () => {
    setMore(true)
    try {
      const r = await fetch(`/api/search/advanced?${searchParamsFor(urlQ, { type, sort, within, openOnly, page: page + 1 })}`)
      if (!r.ok) throw new Error(String(r.status))
      const j: SearchResponse = await r.json()
      setExtra((e) => [...e, ...j.hits]); setPage((p) => p + 1)
      setData((d) => (d ? { ...d, hasMore: j.hasMore } : d))
    } catch {
      // The button stays, so trying again is one click.
    } finally { setMore(false) }
  }

  const hits = data ? [...data.hits, ...extra] : []
  const tokens = data?.tokens ?? []
  const query = urlQ.trim()
  const urlTarget = looksLikeUrl(input.trim()) ? normalizeExternalUrl(input.trim()) : null
  const filtersOn = Boolean(within || openOnly || sort !== "relevance")
  const totalAll = data ? SEARCH_KINDS.reduce((n, k) => n + data.facets[k], 0) : 0

  // Suggestions under the empty box: recent first, then trending.
  const suggestions = React.useMemo(
    () => [
      ...recent.map((text) => ({ text, recent: true })),
      ...trending.filter((t) => !recent.some((r) => r.toLowerCase() === t.toLowerCase())).slice(0, 6).map((text) => ({ text, recent: false })),
    ],
    [recent, trending]
  )
  const showSuggest = focused && !input.trim() && suggestions.length > 0
  const runSearch = (q: string, patch: Record<string, string | null> = {}) => {
    setInput(q)
    update({ q: q || null, ...patch })
    inputRef.current?.blur()
  }

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggest && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault()
      const n = suggestions.length
      setActiveSuggestion((i) => (e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n))
    } else if (e.key === "Enter" && showSuggest && activeSuggestion >= 0) {
      e.preventDefault()
      runSearch(suggestions[activeSuggestion].text)
    } else if (e.key === "Escape") {
      if (input) { setInput(""); update({ q: null }) } else inputRef.current?.blur()
    }
  }

  const clearRecent = () => {
    clearRecentSearches()
    setRecent([])
  }

  return (
    <div className="cj-home cj-soft min-h-[70vh] text-foreground">
      <div className="cj-container !max-w-3xl pb-16 pt-6 sm:pt-10">
        <h1 className={cn("cj-title", query && "sr-only")}>{query ? `Search results for ${query}` : "Search"}</h1>
        {!query && <p className="mt-1 text-[0.9375rem] text-muted-foreground">Jobs, results, admit cards, answer keys, admissions and articles, all in one place.</p>}

        {/* ── Search box ── */}
        <form
          role="search"
          onSubmit={(e) => { e.preventDefault(); runSearch(input.trim()) }}
          className={cn("relative", query ? "mt-0" : "mt-5")}
        >
          <div
            className={cn(
              "flex h-14 items-center gap-3 rounded-full border bg-[var(--cj-surface)] pl-5 pr-2 shadow-[var(--cj-shadow)] transition-colors",
              focused ? "border-foreground" : "border-[var(--cj-border-strong)] hover:border-foreground"
            )}
          >
            {loading && query ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" aria-hidden /> : <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
            <input
              ref={inputRef}
              type="search"
              value={input}
              onChange={(e) => { setInput(e.target.value); setActiveSuggestion(-1) }}
              onFocus={() => { setFocused(true); setActiveSuggestion(-1) }}
              onBlur={() => setTimeout(() => setFocused(false), 120)}
              onKeyDown={onInputKey}
              placeholder="Search jobs, results, admit cards…"
              aria-label="Search ChayanJobs"
              role="combobox"
              aria-expanded={showSuggest}
              aria-controls="search-suggestions"
              aria-autocomplete="list"
              aria-activedescendant={showSuggest && activeSuggestion >= 0 ? `suggestion-${activeSuggestion}` : undefined}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {input ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => { setInput(""); update({ q: null }); inputRef.current?.focus() }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--cj-surface-2)] hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            ) : (
              <kbd className="mr-2 hidden h-6 items-center rounded-md border border-[var(--cj-border-strong)] px-1.5 text-xs font-medium text-muted-foreground sm:inline-flex" title="Press / to search">/</kbd>
            )}
            <button type="submit" className="cj-btn cj-btn-primary h-10 shrink-0 px-4 sm:px-5">
              <span className="hidden sm:inline">Search</span>
              <Search className="h-4 w-4 sm:hidden" aria-hidden />
              <span className="sr-only sm:hidden">Search</span>
            </button>
          </div>

          {showSuggest && (
            <div className="cj-card absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden py-2 !shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)]">
              <ul id="search-suggestions" role="listbox" aria-label="Suggestions">
                {suggestions.map((s, i) => {
                  const first = i === 0 || suggestions[i - 1].recent !== s.recent
                  return (
                    <React.Fragment key={`${s.recent}-${s.text}`}>
                      {first && (
                        <li role="presentation" className={cn("flex items-center justify-between px-5 pb-1 pt-2 text-xs font-semibold text-muted-foreground", i > 0 && "mt-1 border-t border-[var(--cj-border)] pt-3")}>
                          {s.recent ? "Recent searches" : "Trending now"}
                          {s.recent && (
                            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={clearRecent} className="font-medium hover:text-foreground hover:underline">
                              Clear
                            </button>
                          )}
                        </li>
                      )}
                      <li
                        id={`suggestion-${i}`}
                        role="option"
                        aria-selected={activeSuggestion === i}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => runSearch(s.text)}
                        onMouseEnter={() => setActiveSuggestion(i)}
                        className={cn("flex cursor-pointer items-center gap-3 px-5 py-2.5 text-[0.9375rem]", activeSuggestion === i && "bg-[var(--cj-surface-2)]")}
                      >
                        {s.recent ? <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /> : <TrendingUp className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
                        <span className="truncate">{s.text}</span>
                      </li>
                    </React.Fragment>
                  )
                })}
              </ul>
            </div>
          )}
        </form>

        {!query && trending.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden /> Trending
            </span>
            {trending.slice(0, 5).map((t) => (
              <button key={t} type="button" onClick={() => runSearch(t)} className="cj-chip !h-8 !text-xs">{t}</button>
            ))}
          </div>
        )}

        {/* A pasted link opens through the in-app browser, in a new tab. */}
        {urlTarget && (
          <a
            href={buildBrowseUrl(urlTarget, { from: "/search" })}
            target="_blank"
            rel="noopener noreferrer"
            className="cj-card cj-card-link mt-3 flex items-center gap-3 p-3.5"
          >
            <span className="cj-tile h-10 w-10"><Globe className="h-5 w-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Open {getExternalHostname(urlTarget)}</span>
              <span className="block truncate text-xs text-muted-foreground">Opens in a new tab, with forms and PDFs working</span>
            </span>
            <ArrowUpRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          </a>
        )}

        {/* ── Sections ── */}
        <div role="group" aria-label="Search in" className="cj-scroll -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
          <SectionChip active={!type} onClick={() => update({ type: null })} label="All" count={data && query ? totalAll : null} />
          {SEARCH_KINDS.map((k) => (
            <SectionChip
              key={k}
              active={type === k}
              onClick={() => update({ type: k })}
              label={SEARCH_KIND_META[k].label}
              count={data && query ? data.facets[k] : null}
              empty={!!data && !!query && data.facets[k] === 0}
            />
          ))}
        </div>

        {/* ── Count and refinements ── */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-b border-[var(--cj-border)] pb-3">
          <p className="mr-auto min-h-5 text-sm text-muted-foreground" aria-live="polite">
            {loading ? "Searching…" : data ? (
              query ? (
                <><strong className="font-semibold text-foreground">{data.total.toLocaleString("en-IN")}</strong> {data.total === 1 ? "result" : "results"}</>
              ) : type ? `Latest in ${SEARCH_KIND_META[type].label}` : "Latest updates"
            ) : null}
          </p>
          <Refine label="Sort" value={sort} options={SORTS} onChange={(v) => update({ sort: v === "relevance" ? null : v })} active={sort !== "relevance"} />
          <Refine label="Posted" value={within} options={WITHIN} onChange={(v) => update({ within: v || null })} active={!!within} />
          <button
            type="button"
            aria-pressed={openOnly}
            onClick={() => update({ open: openOnly ? null : "1" })}
            className="cj-chip"
            title="Hide jobs and admissions past their last date"
          >
            Open only
          </button>
          {filtersOn && (
            <button type="button" onClick={() => update({ sort: null, within: null, open: null })} className="cj-link h-9 px-1 text-muted-foreground hover:text-foreground">
              Reset
            </button>
          )}
        </div>

        {data?.suggestion && query && query.toLowerCase() !== data.suggestion && !loading && (
          <p className="mt-4 text-sm text-muted-foreground">
            Did you mean{" "}
            <button type="button" onClick={() => runSearch(data.suggestion!)} className="font-semibold text-brick underline underline-offset-4">
              {data.suggestion}
            </button>
            ?
          </p>
        )}

        {/* ── Results ── */}
        <div className="mt-4">
          {loading ? (
            <ul className="cj-card divide-y divide-[var(--cj-border)] overflow-hidden" aria-hidden>
              {Array.from({ length: 5 }).map((_, i) => (
                <li key={i} className="flex gap-4 p-5">
                  <span className="cj-skel h-10 w-10 shrink-0 !rounded-[12px]" />
                  <span className="flex-1 space-y-2.5">
                    <span className="cj-skel block h-3 w-28" />
                    <span className="cj-skel block h-4 w-4/5" />
                    <span className="cj-skel block h-3 w-1/2" />
                  </span>
                </li>
              ))}
            </ul>
          ) : error ? (
            <div className="cj-card p-8 text-center">
              <p className="cj-h3">Search is not responding</p>
              <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
              <button type="button" onClick={() => setRetry((n) => n + 1)} className="cj-btn cj-btn-outline mt-4">
                <RotateCw className="h-4 w-4" aria-hidden /> Try again
              </button>
            </div>
          ) : hits.length === 0 ? (
            <NoResults
              query={query}
              filtersOn={filtersOn || !!type}
              trending={trending}
              onClear={() => update({ type: null, sort: null, within: null, open: null })}
              onPick={(t) => runSearch(t, { type: null })}
            />
          ) : (
            <>
              <ul className="cj-card divide-y divide-[var(--cj-border)] overflow-hidden">
                <InlineAds>
                  {hits.map((h) => <ResultRow key={`${h.kind}-${h.id}`} hit={h} tokens={tokens} />)}
                </InlineAds>
              </ul>
              {data?.hasMore && (
                <div className="mt-6 flex justify-center">
                  <button type="button" onClick={loadMore} disabled={more} className="cj-btn cj-btn-outline disabled:opacity-60">
                    {more && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Show more results
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {!query && !loading && <BrowseSections />}

        <p className="mt-8 hidden text-center text-xs text-muted-foreground sm:block">
          Tip: press <kbd className="rounded border border-[var(--cj-border-strong)] px-1">/</kbd> to search from anywhere on this page, or paste a website link to open it here.
        </p>
      </div>
    </div>
  )
}

function SectionChip({ active, onClick, label, count, empty }: { active: boolean; onClick: () => void; label: string; count: number | null; empty?: boolean }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("cj-chip shrink-0", empty && !active && "text-muted-foreground")}>
      {label}
      {count !== null && <span className={cn("tabular-nums text-xs", active ? "opacity-70" : "text-muted-foreground")}>{count.toLocaleString("en-IN")}</span>}
    </button>
  )
}

function Refine<T extends string>({ label, value, options, onChange, active }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; active: boolean }) {
  return (
    <label className="relative inline-flex">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} data-active={active} className="cj-select !h-9 !text-[0.8125rem]">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </label>
  )
}

function ResultRow({ hit, tokens }: { hit: SearchHit; tokens: string[] }) {
  const { icon: Icon, tint } = KIND[hit.kind]
  const external = hit.href.startsWith("/browse") ? { target: "_blank", rel: "noopener noreferrer" } : {}
  const facts = [
    hit.location && { icon: MapPin, text: hit.location },
    hit.vacancies != null && { icon: Users, text: `${hit.vacancies.toLocaleString("en-IN")} posts` },
    hit.salary && { icon: Wallet, text: hit.salary },
    hit.lastDate && { icon: CalendarClock, text: `Last date ${formatDate(hit.lastDate)}` },
  ].filter(Boolean) as { icon: React.ElementType; text: string }[]

  return (
    <li className="group relative flex gap-3.5 p-4 transition-colors hover:bg-[var(--cj-surface-2)] sm:gap-4 sm:p-5">
      <span data-tint={tint} className="cj-tint flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border" aria-hidden>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground/80">{SEARCH_KIND_META[hit.kind].singular}</span>
          <span aria-hidden>·</span>
          <time dateTime={hit.date}>{formatDate(hit.date)}</time>
          <StateBadge hit={hit} />
          {hit.trending && <span className="cj-badge cj-badge-warn">Trending</span>}
        </div>

        <h2 className="mt-1 text-[1.0625rem] font-semibold leading-snug">
          <Link prefetch={false} href={hit.href} {...external} className="outline-none after:absolute after:inset-0 after:content-[''] group-hover:underline focus-visible:underline focus-visible:after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-foreground focus-visible:after:ring-inset">
            <Highlight text={hit.title} tokens={tokens} />
          </Link>
        </h2>
        {hit.subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground"><Highlight text={hit.subtitle} tokens={tokens} /></p>}
        {hit.snippet && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground"><Highlight text={hit.snippet} tokens={tokens} /></p>}

        {facts.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted-foreground">
            {facts.map((f) => (
              <li key={f.text} className="inline-flex min-w-0 items-center gap-1.5">
                <f.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{f.text}</span>
              </li>
            ))}
          </ul>
        )}

        {hit.actions.length > 0 && (
          <div className="relative z-10 mt-3.5 flex flex-wrap gap-2">
            {hit.actions.map((a) => {
              const AIcon = ACTION_ICON[a.kind] ?? FileText
              return (
                <a
                  key={a.label}
                  href={a.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("cj-btn !h-9 !px-4 !text-[0.8125rem]", a.primary ? "cj-btn-primary" : "cj-btn-outline")}
                >
                  <AIcon className="h-4 w-4" aria-hidden /> {a.label}
                  <span className="sr-only"> for {hit.title} (opens in a new tab)</span>
                </a>
              )
            })}
          </div>
        )}
      </div>
    </li>
  )
}

function NoResults({ query, filtersOn, trending, onClear, onPick }: { query: string; filtersOn: boolean; trending: string[]; onClear: () => void; onPick: (t: string) => void }) {
  return (
    <div className="cj-card px-6 py-10 text-center">
      <span className="cj-tile mx-auto h-12 w-12"><SearchX className="h-5 w-5" aria-hidden /></span>
      <p className="cj-h3 mt-4">{query ? `No results for “${query}”` : "Nothing here yet"}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        {filtersOn ? "Try searching all sections, or remove the filters." : "Check the spelling, or try a shorter name like “SSC CGL” or “bank PO”."}
      </p>
      {filtersOn && (
        <button type="button" onClick={onClear} className="cj-btn cj-btn-primary mt-5">Search everything</button>
      )}
      {trending.length > 0 && (
        <div className="mt-6">
          <p className="text-xs font-semibold text-muted-foreground">People are searching for</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {trending.slice(0, 6).map((t) => (
              <button key={t} type="button" onClick={() => onPick(t)} className="cj-chip">{t}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function BrowseSections() {
  return (
    <section aria-labelledby="browse-title" className="mt-10">
      <h2 id="browse-title" className="cj-h3">Browse by section</h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {SEARCH_KINDS.map((k) => {
          const { icon: Icon, tint } = KIND[k]
          return (
            <li key={k}>
              <Link prefetch={false} href={SEARCH_KIND_META[k].listHref} className="cj-card cj-card-link flex items-center gap-3 p-3.5">
                <span data-tint={tint} className="cj-tint flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border" aria-hidden>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate text-sm font-semibold">{SEARCH_KIND_META[k].label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
