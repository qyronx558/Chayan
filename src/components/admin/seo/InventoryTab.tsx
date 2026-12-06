"use client"

import { useEffect, useRef, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Bot, ChevronLeft, ChevronRight, EyeOff, Eye, Loader2, RefreshCw, Search, Sparkles, Undo2, X } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { AGENTS } from "@/lib/seo-agent/registry"
import type { AgentId } from "@/lib/seo-agent/types"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ago, Empty, ErrorNote, issueLabel, n, NUM, PositionTrack, Score, Section, SEO_KEY, Segmented, selectCls, Tag, TD, TH, typeLabel, useSeoAction } from "./shared"

interface Row {
  id: string
  entityType: string
  entityId: string
  path: string
  title: string
  live: boolean
  noindex: boolean
  seoScore: number
  aiScore: number
  issueCount: number
  criticalCount: number
  views24h: number
  views7d: number
  velocity: number
  searchVisits7d: number
  aiVisits7d: number
  gscClicks: number
  gscImpressions: number
  gscPosition: number | null
  indexStatus: string | null
  contentAt: string | null
  overriddenAt: string | null
}

interface ListResponse {
  total: number
  page: number
  pageSize: number
  rows: Row[]
}

export interface InventoryFilters {
  type: string
  q: string
  sort: string
  issue: string
  severity: string
  live: string
  overridden: boolean
  noindex: boolean
}

export const DEFAULT_FILTERS: InventoryFilters = { type: "", q: "", sort: "views", issue: "", severity: "", live: "true", overridden: false, noindex: false }

const SORTS: [string, string][] = [
  ["views", "Most read (7 d)"],
  ["velocity", "Fastest growing"],
  ["issues", "Most issues"],
  ["seo", "Lowest SEO score"],
  ["ai", "Lowest AI readiness"],
  ["impressions", "Google impressions"],
  ["clicks", "Google clicks"],
  ["position", "Best position"],
  ["ai-visits", "AI engine visits"],
  ["stale", "Oldest content"],
  ["updated", "Recently updated"],
]

/** Saved views: one click to the lists an SEO editor opens every day. */
const LENSES: { id: string; label: string; hint: string; filters: Partial<InventoryFilters> }[] = [
  { id: "all", label: "All live", hint: "Every live page, most read first", filters: {} },
  { id: "critical", label: "Needs fixing", hint: "Pages with a critical issue", filters: { severity: "critical" } },
  { id: "trending", label: "Trending", hint: "Growing fastest against their usual pace", filters: { sort: "velocity" } },
  { id: "ai", label: "Weak for AI", hint: "Lowest AI-readiness first", filters: { sort: "ai" } },
  { id: "expired", label: "Closed, still indexed", hint: "Last date passed but still in Google", filters: { issue: "expired_indexed" } },
  { id: "edited", label: "Edited", hint: "Pages with SEO edits", filters: { overridden: true } },
  { id: "hidden", label: "Hidden", hint: "Marked noindex", filters: { noindex: true, live: "all" } },
]

const lensFilters = (l: (typeof LENSES)[number]): InventoryFilters => ({ ...DEFAULT_FILTERS, ...l.filters })
const sameFilters = (a: InventoryFilters, b: InventoryFilters) => (Object.keys(a) as (keyof InventoryFilters)[]).every((k) => a[k] === b[k])

const BULK: { action: string; label: string; icon: typeof RefreshCw; title: string }[] = [
  { action: "refresh", label: "Refresh & ping", icon: RefreshCw, title: "Bump the modified date, rebuild the pages and notify search engines" },
  { action: "ai-fill", label: "AI fill", icon: Sparkles, title: "AI writes meta, quick answer and FAQ for up to 10 pages without manual edits" },
  { action: "noindex", label: "Hide", icon: EyeOff, title: "Noindex: remove from search engines and sitemaps" },
  { action: "index", label: "Show", icon: Eye, title: "Allow indexing again" },
  { action: "reset", label: "Reset edits", icon: Undo2, title: "Remove SEO edits and return to the page's own values" },
]

export function InventoryTab({ filters, setFilters: setParentFilters, onOpen }: { filters: InventoryFilters; setFilters: (f: InventoryFilters) => void; onOpen: (type: string, id: string) => void }) {
  const [page, setPage] = useState(1)
  // The tab remounts whenever another tab sends filters here, so this only needs the initial value.
  const [qInput, setQInput] = useState(filters.q)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const searchRef = useRef<HTMLInputElement>(null)
  const setFilters = (f: InventoryFilters) => {
    setPage(1)
    setParentFilters(f)
  }

  // "/" jumps to search, like most data tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) && !el.isContentEditable) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const params = new URLSearchParams({ page: String(page), pageSize: "25", sort: filters.sort, live: filters.live })
  if (filters.type) params.set("type", filters.type)
  if (filters.q) params.set("q", filters.q)
  if (filters.issue) params.set("issue", filters.issue)
  if (filters.severity) params.set("severity", filters.severity)
  if (filters.overridden) params.set("overridden", "true")
  if (filters.noindex) params.set("noindex", "true")

  const q = useQuery({
    queryKey: [...SEO_KEY, "pages", params.toString()],
    queryFn: () => fetcher<ListResponse>(`/api/admin/seo/pages?${params}`),
    placeholderData: keepPreviousData,
  })
  const bulk = useSeoAction<{ action: string; items: { entityType: string; entityId: string }[] }, { done?: number; refreshed?: number; errors?: string[] }>(
    "post",
    "/api/admin/seo/bulk",
    (r) => `Done: ${r.done ?? r.refreshed ?? 0} page(s)${r.errors?.length ? `, ${r.errors.length} skipped` : ""}.`
  )

  const rows = q.data?.rows ?? []
  const items = rows.filter((r) => selected.has(r.id)).map((r) => ({ entityType: r.entityType, entityId: r.entityId }))
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const act = (action: string) => bulk.mutate({ action, items }, { onSuccess: () => setSelected(new Set()) })
  // Hand the selection to the autopilot: the pages jump the queue (pinned) for the chosen agents.
  const queue = useSeoAction<{ items: { entityType: string; entityId: string }[]; agents: AgentId[] }, { queued: number }>("post", "/api/admin/seo/agent/tasks", (r) => `${r.queued} task(s) queued for the next autopilot run. Drafts will wait in Autopilot → Review.`)
  const queueFor = (agents: AgentId[]) => queue.mutate({ items, agents }, { onSuccess: () => setSelected(new Set()) })
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1
  const from = q.data ? (q.data.page - 1) * q.data.pageSize + 1 : 0
  const to = q.data ? Math.min(q.data.total, from + rows.length - 1) : 0
  const activeLens = LENSES.find((l) => sameFilters({ ...lensFilters(l), q: filters.q, type: filters.type }, filters))
  const sortLabel = SORTS.find(([v]) => v === filters.sort)?.[1] ?? filters.sort

  return (
    <div className="space-y-4">
      {/* Lenses */}
      <nav aria-label="Saved views" className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:thin]">
        {LENSES.map((l) => {
          const active = activeLens?.id === l.id
          return (
            <button
              key={l.id}
              type="button"
              title={l.hint}
              aria-pressed={active}
              onClick={() => {
                setQInput("")
                setFilters(lensFilters(l))
              }}
              className={cn(
                "h-9 shrink-0 border px-3 font-mono text-[14px] font-semibold transition-colors",
                active ? "border-foreground bg-foreground text-background" : "border-rule bg-background text-foreground hover:border-foreground"
              )}
            >
              {l.label}
            </button>
          )
        })}
      </nav>

      <Section
        title="Content inventory"
        description={q.data ? `${n(q.data.total)} ${q.data.total === 1 ? "page" : "pages"} · sorted by ${sortLabel.toLowerCase()}. Open a row to edit its SEO.` : "Every public page with its scores, traffic and Google numbers."}
        flush
      >
        {/* Toolbar */}
        <form
          className="flex flex-wrap items-center gap-2 border-y border-rule bg-paper-2/40 px-4 py-2.5 sm:px-5"
          onSubmit={(e) => {
            e.preventDefault()
            setFilters({ ...filters, q: qInput.trim() })
          }}
        >
          <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input ref={searchRef} value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Search title or URL" aria-label="Search pages" className="h-9 pl-8 pr-8 text-[15px]" />
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 border border-rule px-1 font-mono text-[12px] text-muted-foreground">/</kbd>
          </div>
          <select aria-label="Content type" className={selectCls} value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
            <option value="">All types</option>
            {SEO_ENTITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {typeLabel(t)}
              </option>
            ))}
          </select>
          <select aria-label="Sort" className={selectCls} value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
            {SORTS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <Segmented
            label="Status"
            value={filters.live}
            onChange={(v) => setFilters({ ...filters, live: v })}
            options={[
              { value: "true", label: "Live" },
              { value: "false", label: "Not live" },
              { value: "all", label: "All" },
            ]}
          />
          {(filters.issue || filters.severity || filters.overridden || filters.noindex) && (
            <span className="flex flex-wrap items-center gap-1.5">
              {filters.issue && <FilterChip label={issueLabel(filters.issue)} onClear={() => setFilters({ ...filters, issue: "" })} />}
              {filters.severity && <FilterChip label="Critical only" onClear={() => setFilters({ ...filters, severity: "" })} />}
              {filters.overridden && <FilterChip label="Edited" onClear={() => setFilters({ ...filters, overridden: false })} />}
              {filters.noindex && <FilterChip label="Hidden" onClear={() => setFilters({ ...filters, noindex: false })} />}
            </span>
          )}
          {q.isFetching && <Loader2 className="ml-auto h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading" />}
        </form>

        {q.isError ? (
          <div className="p-4 sm:p-5">
            <ErrorNote error={q.error} />
          </div>
        ) : !q.data ? (
          <div className="space-y-px p-4 sm:p-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-4 sm:p-5">
            <Empty title="No pages match">Clear a filter, or pick another view above. If the desk is new, build the inventory from the front page.</Empty>
          </div>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", q.isPlaceholderData && "opacity-60")}>
            <table className="w-full min-w-[1040px] border-collapse text-[15px]">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className={cn(TH, "w-10")}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--color-ink)]"
                      aria-label="Select every page on this screen"
                      checked={allOnPage}
                      onChange={() => setSelected((s) => (allOnPage ? new Set([...s].filter((id) => !rows.some((r) => r.id === id))) : new Set([...s, ...rows.map((r) => r.id)])))}
                    />
                  </th>
                  <th className={TH}>Page</th>
                  <th className={TH}>SEO</th>
                  <th className={TH}>AI</th>
                  <th className={TH}>Issues</th>
                  <th className={`${TH} text-right`}>Views, 7 d</th>
                  <th className={`${TH} text-right`}>Search · AI</th>
                  <th className={TH}>Google position</th>
                  <th className={TH}>Index</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const checked = selected.has(r.id)
                  return (
                    <tr
                      key={r.id}
                      tabIndex={0}
                      onClick={() => onOpen(r.entityType, r.entityId)}
                      onKeyDown={(e) => e.key === "Enter" && onOpen(r.entityType, r.entityId)}
                      className={cn("group cursor-pointer outline-none transition-colors hover:bg-paper-2/60 focus-visible:bg-paper-2", checked && "bg-paper-2/80")}
                    >
                      <td className={TD} onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" aria-label={`Select ${r.title}`} checked={checked} onChange={() => toggle(r.id)} />
                      </td>
                      <td className={cn(TD, "max-w-[30rem]")}>
                        <p className="truncate text-[15.5px] font-semibold text-foreground group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4" title={r.title}>
                          {r.title}
                        </p>
                        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 font-mono text-[13px] text-muted-foreground">
                          <span className="shrink-0">{typeLabel(r.entityType)}</span>
                          <span aria-hidden>·</span>
                          <span className="truncate">{r.path}</span>
                          {r.overriddenAt && <Tag>edited</Tag>}
                          {r.noindex && <Tag tone="accent">hidden</Tag>}
                          {!r.live && <Tag>not live</Tag>}
                        </p>
                      </td>
                      <td className={TD}>
                        <Score value={r.seoScore} label="SEO" />
                      </td>
                      <td className={TD}>
                        <Score value={r.aiScore} label="AI readiness" />
                      </td>
                      <td className={cn(TD, "whitespace-nowrap font-mono text-[13.5px]")}>
                        {r.issueCount === 0 ? (
                          <span className="text-muted-foreground">None</span>
                        ) : (
                          <>
                            {r.criticalCount > 0 && <span className="font-semibold text-brick">{r.criticalCount} critical</span>}
                            {r.criticalCount > 0 && r.issueCount > r.criticalCount && <span className="text-muted-foreground"> + </span>}
                            {r.issueCount > r.criticalCount && <span className="text-muted-foreground">{r.issueCount - r.criticalCount} more</span>}
                          </>
                        )}
                      </td>
                      <td className={cn(TD, NUM)} title={`${n(r.views24h)} views in the last 24 h`}>
                        <span className="font-semibold text-foreground">{n(r.views7d)}</span>
                        {r.velocity >= 2 ? (
                          <span className="block text-[12.5px] font-semibold text-brick">↑ {r.velocity.toFixed(1)}× pace</span>
                        ) : r.views24h ? (
                          <span className="block text-[12.5px] text-muted-foreground">{r.velocity.toFixed(1)}× pace</span>
                        ) : null}
                      </td>
                      <td className={cn(TD, NUM, "text-muted-foreground")}>
                        <span className="text-foreground">{n(r.searchVisits7d)}</span> · {n(r.aiVisits7d)}
                      </td>
                      <td className={TD}>
                        {r.gscImpressions ? (
                          <span className="flex flex-col gap-0.5">
                            <PositionTrack position={r.gscPosition} />
                            <span className="font-mono text-[12.5px] text-muted-foreground">{n(r.gscClicks)} clicks</span>
                          </span>
                        ) : (
                          <span className="font-mono text-[13.5px] text-muted-foreground">No data</span>
                        )}
                      </td>
                      <td className={TD} title={r.indexStatus ? `${r.indexStatus} · content ${ago(r.contentAt)}` : undefined}>
                        {r.indexStatus ? <Tag tone={/not|error|excluded|blocked/i.test(r.indexStatus) ? "accent" : "plain"} className="max-w-[9rem] truncate">{r.indexStatus}</Tag> : <span className="font-mono text-[13.5px] text-muted-foreground">-</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {q.data && q.data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <span className="font-mono text-[13.5px] text-muted-foreground">
              {n(from)}–{n(to)} of {n(q.data.total)}
            </span>
            {pages > 1 && (
              <div className="flex items-center gap-1">
                <PageButton label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </PageButton>
                <span className="px-2 font-mono text-[13.5px] tabular-nums">
                  Page {page} of {n(pages)}
                </span>
                <PageButton label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </PageButton>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* Floating action bar for the selection */}
      {items.length > 0 && (
        <div role="toolbar" aria-label="Bulk actions" className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-fit flex-wrap items-center gap-1 border border-foreground bg-foreground px-2 py-1.5 text-background shadow-[4px_4px_0_0_var(--color-rule)] motion-safe:animate-fade-in-up">
          <span className="px-2 font-mono text-[14px] font-semibold tabular-nums">{items.length} selected</span>
          <span aria-hidden className="mx-1 h-5 w-px bg-background/30" />
          {BULK.map((b) => (
            <button
              key={b.action}
              type="button"
              title={b.title}
              disabled={bulk.isPending}
              onClick={() => act(b.action)}
              className="inline-flex h-9 items-center gap-1.5 px-2.5 font-mono text-[14px] font-semibold hover:bg-background/15 disabled:opacity-50"
            >
              <b.icon className="h-4 w-4" aria-hidden />
              {b.label}
            </button>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" disabled={queue.isPending} title="Let an AI agent draft improvements for review" className="inline-flex h-9 items-center gap-1.5 px-2.5 font-mono text-[14px] font-semibold hover:bg-background/15 disabled:opacity-50">
                <Bot className="h-4 w-4" aria-hidden />
                Queue for agent
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="w-64 rounded-none">
              <DropdownMenuLabel className="font-mono text-[12.5px] text-muted-foreground">Draft improvements with</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => queueFor(AGENTS.filter((a) => a.id !== "body").map((a) => a.id))}>Every SEO agent</DropdownMenuItem>
              <DropdownMenuSeparator />
              {AGENTS.map((a) => (
                <DropdownMenuItem key={a.id} onSelect={() => queueFor([a.id])} className="flex-col items-start gap-0">
                  <span className="font-semibold">{a.label}</span>
                  <span className="text-[13px] text-muted-foreground">{a.writes.join(", ")}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {bulk.isPending || queue.isPending ? (
            <Loader2 className="mx-2 h-4 w-4 animate-spin" aria-label="Working" />
          ) : (
            <button type="button" onClick={() => setSelected(new Set())} aria-label="Clear selection" className="inline-flex h-9 w-9 items-center justify-center hover:bg-background/15">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-8 items-center gap-1 border border-foreground bg-background pl-2.5 font-mono text-[13.5px] text-foreground">
      {label}
      <button type="button" onClick={onClear} aria-label={`Remove filter ${label}`} className="inline-flex h-8 w-7 items-center justify-center hover:bg-paper-2">
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  )
}

function PageButton({ children, label, disabled, onClick }: { children: React.ReactNode; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="inline-flex h-9 w-9 items-center justify-center border border-rule hover:border-foreground disabled:pointer-events-none disabled:opacity-40">
      {children}
    </button>
  )
}
