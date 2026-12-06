"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Bookmark, CheckCheck, Inbox, Loader2, Search, SlidersHorizontal, Trash2, X } from "lucide-react"
import { api, fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { AGENTS } from "@/lib/seo-agent/registry"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { ago, n, SEO_KEY, typeLabel } from "../shared"
import { AP_BASE, AP_KEY, DEFAULT_INBOX, useProposals, type InboxFilters, type ProposalRow } from "./data"
import { ProposalDetail, RejectDialog } from "./ProposalDetail"
import { CARD, AP_PORTAL, AgentIcon, Button, DeltaChip, Empty, ErrorNote, FacetChip, Kbd, RiskBadge, StatusPill, selectCls } from "./ui"

/**
 * Review inbox: a virtualized list (thousands of rows stay smooth) beside the detail pane.
 * Keyboard first: J/K move, A approve, E edit, R reject, X select, Shift+A approve selection.
 * After a decision the next proposal opens; approvals can be undone from the toast.
 */

const STATUS_TABS = [
  { value: "PENDING", label: "Awaiting review" },
  { value: "BLOCKED", label: "Blocked" },
  { value: "APPLIED", label: "Live" },
  { value: "REJECTED", label: "Rejected" },
  { value: "STALE,FAILED,REVERTED", label: "Other" },
]

interface SavedView {
  id: string
  name: string
  filters: Partial<InboxFilters>
}

export function ReviewInbox({ initial, openId, onOpen }: { initial?: Partial<InboxFilters>; openId: string | null; onOpen: (id: string | null) => void }) {
  const [f, setF] = useState<InboxFilters>({ ...DEFAULT_INBOX, ...initial })
  const [qText, setQText] = useState(f.q)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [rejectOpen, setRejectOpen] = useState(false)
  const [bulkReject, setBulkReject] = useState(false)
  // Editing belongs to one proposal: moving to another closes the editor.
  const [editingId, setEditingId] = useState<string | null>(null)
  const editing = editingId !== null && editingId === openId
  const setEditing = useCallback((v: boolean) => setEditingId(v ? openId : null), [openId])
  const [busy, setBusy] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const qc = useQueryClient()
  const list = useProposals(f)
  const items = useMemo(() => list.data?.items ?? [], [list.data])
  const counts = list.data?.counts ?? {}
  const idx = items.findIndex((i) => i.id === openId)

  // Debounced search.
  useEffect(() => {
    const t = setTimeout(() => setF((x) => (x.q === qText ? x : { ...x, q: qText })), 300)
    return () => clearTimeout(t)
  }, [qText])

  // Open the first item when nothing is open (desktop only: on mobile the detail is a sheet).
  useEffect(() => {
    if (!openId && items.length && window.matchMedia("(min-width: 1024px)").matches) onOpen(items[0].id)
  }, [openId, items, onOpen])

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: SEO_KEY }), [qc])
  const move = useCallback(
    (d: 1 | -1) => {
      if (!items.length) return
      const next = items[Math.min(items.length - 1, Math.max(0, (idx < 0 ? -1 : idx) + d))]
      if (next) onOpen(next.id)
    },
    [items, idx, onOpen]
  )
  const advanceFrom = useCallback(
    (id: string) => {
      const i = items.findIndex((x) => x.id === id)
      const next = items[i + 1] ?? items[i - 1]
      onOpen(next && next.id !== id ? next.id : null)
    },
    [items, onOpen]
  )

  const approve = useCallback(
    async (id: string) => {
      setBusy(true)
      try {
        await api.post(`${AP_BASE}/proposals/${id}`, { decision: "approve" })
        advanceFrom(id)
        toast("Approved: the change is live", "success", {
          label: "Undo",
          onClick: async () => {
            try {
              await api.post(`${AP_BASE}/proposals/${id}/revert`, { reason: "Undone right after approval" })
              toast("Undone: the page is back to how it was", "default")
            } catch (e) {
              toast((e as Error).message, "destructive")
            }
            refresh()
          },
        })
      } catch (e) {
        toast((e as Error).message, "destructive")
      } finally {
        setBusy(false)
        refresh()
      }
    },
    [advanceFrom, refresh]
  )

  const reject = useCallback(
    async (id: string, reason?: string) => {
      setBusy(true)
      try {
        await api.post(`${AP_BASE}/proposals/${id}`, { decision: "reject", reason })
        advanceFrom(id)
        toast("Rejected", "default")
      } catch (e) {
        toast((e as Error).message, "destructive")
      } finally {
        setBusy(false)
        refresh()
      }
    },
    [advanceFrom, refresh]
  )

  const revert = useCallback(
    async (id: string) => {
      try {
        await api.post(`${AP_BASE}/proposals/${id}/revert`, {})
        toast("Reverted: the page is back to how it was", "success")
      } catch (e) {
        toast((e as Error).message, "destructive")
      }
      refresh()
    },
    [refresh]
  )

  const bulk = useCallback(
    async (decision: "approve" | "reject", reason?: string) => {
      const ids = [...selected]
      if (!ids.length) return
      setBusy(true)
      try {
        let done = 0
        const errors: string[] = []
        for (let i = 0; i < ids.length; i += 100) {
          const r = await api.post<{ done: number; errors: string[] }>(`${AP_BASE}/proposals/bulk`, { decision, ids: ids.slice(i, i + 100), reason })
          done += r.done
          errors.push(...(r.errors ?? []))
        }
        toast(`${decision === "approve" ? "Approved" : "Rejected"} ${done} of ${ids.length}${errors.length ? `. ${errors.length} skipped (stale or failing checks)` : ""}`, errors.length ? "default" : "success")
        setSelected(new Set())
      } catch (e) {
        toast((e as Error).message, "destructive")
      } finally {
        setBusy(false)
        refresh()
      }
    },
    [selected, refresh]
  )

  const toggle = useCallback((id: string) => setSelected((s) => {
    const next = new Set(s)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  }), [])

  // Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return
      if (e.metaKey || e.ctrlKey || e.altKey || rejectOpen || bulkReject || editing) return
      if (document.querySelector("[role=dialog][data-state=open]")) return
      const cur = items[idx]
      const decidable = cur && (cur.status === "PENDING" || cur.status === "BLOCKED")
      switch (e.key) {
        case "j":
        case "ArrowDown":
          move(1)
          break
        case "k":
        case "ArrowUp":
          move(-1)
          break
        case "a":
          if (decidable && cur.status === "PENDING" && !busy) approve(cur.id)
          break
        case "A":
          if (selected.size && !busy) bulk("approve")
          break
        case "e":
          if (decidable) setEditing(true)
          break
        case "r":
          if (decidable) setRejectOpen(true)
          break
        case "x":
          if (cur) toggle(cur.id)
          break
        case "Escape":
          if (selected.size) setSelected(new Set())
          break
        case "/":
          document.getElementById("ap-inbox-search")?.focus()
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [items, idx, move, approve, bulk, toggle, busy, selected, rejectOpen, bulkReject, editing, setEditing])

  const set = (patch: Partial<InboxFilters>) => {
    setF((x) => ({ ...x, ...patch }))
    setSelected(new Set())
  }
  const allSelected = items.length > 0 && items.every((i) => selected.has(i.id))
  const activeFacets = f.agent.length + f.type.length + f.risk.length + (f.checks ? 1 : 0) + (f.gain ? 1 : 0)

  const handlers = { onApprove: approve, onReject: reject, onSkip: () => move(1), onRevert: revert, busy }

  return (
    <div className={CARD}>
      {/* Status tabs */}
      <div className="flex items-end gap-0 overflow-x-auto border-b border-rule-2 px-2">
        {STATUS_TABS.map((t) => {
          const c = t.value.split(",").reduce((s, k) => s + (counts[k] ?? 0), 0)
          const active = f.status === t.value
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                set({ status: t.value, sort: t.value === "APPLIED" ? "applied" : f.sort === "applied" ? "newest" : f.sort })
                onOpen(null)
              }}
              className={cn("relative -mb-px flex shrink-0 items-center gap-1.5 border-b-[3px] px-3 py-2.5 text-[13.5px] font-semibold transition-colors", active ? "border-ap-bad text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {t.label}
              <span className={cn("min-w-6 px-1.5 text-center text-[12.5px] font-bold tabular-nums", active ? "bg-foreground text-background" : "bg-paper-3")}>{n(c)}</span>
            </button>
          )
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-rule px-3 py-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="ap-inbox-search" value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Search page or path" className="h-8 pl-8 pr-8 text-[14.5px]" />
          <Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd>
        </div>
        <Button variant={filtersOpen || activeFacets ? "default" : "outline"} size="sm" className="h-8" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
          <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" /> Filters{activeFacets ? ` · ${activeFacets}` : ""}
        </Button>
        <select aria-label="Sort" className={cn(selectCls, "h-8")} value={f.sort} onChange={(e) => set({ sort: e.target.value as InboxFilters["sort"] })}>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="gain">Biggest gain</option>
          {f.status === "APPLIED" && <option value="applied">Recently live</option>}
        </select>
        <SavedViews f={f} onApply={(v) => set({ ...DEFAULT_INBOX, ...v })} />
        {list.isFetching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading" />}
      </div>

      {filtersOpen && (
        <div className="space-y-2 border-b border-rule bg-paper-2/40 px-3 py-3">
          <FacetRow label="Agent">
            {AGENTS.map((a) => (
              <FacetChip key={a.id} active={f.agent.includes(a.id)} onClick={() => set({ agent: flip(f.agent, a.id) })}>
                <AgentIcon id={a.id} className="h-3.5 w-3.5" /> {a.label}
              </FacetChip>
            ))}
          </FacetRow>
          <FacetRow label="Type">
            {SEO_ENTITY_TYPES.map((t) => (
              <FacetChip key={t} active={f.type.includes(t)} onClick={() => set({ type: flip(f.type, t) })}>
                {typeLabel(t)}
              </FacetChip>
            ))}
          </FacetRow>
          <FacetRow label="Risk">
            {(["low", "medium", "high"] as const).map((r) => (
              <FacetChip key={r} active={f.risk.includes(r)} onClick={() => set({ risk: flip(f.risk, r) })}>
                {r === "low" ? "Low" : r === "medium" ? "Check" : "High"}
              </FacetChip>
            ))}
          </FacetRow>
          <FacetRow label="Checks">
            {(
              [
                ["clean", "All passed"],
                ["warn", "Warnings"],
                ["fail", "Failed"],
              ] as const
            ).map(([v, l]) => (
              <FacetChip key={v} active={f.checks === v} onClick={() => set({ checks: f.checks === v ? "" : v })}>
                {l}
              </FacetChip>
            ))}
          </FacetRow>
          <FacetRow label="Gain">
            {[0, 5, 10, 20].map((g) => (
              <FacetChip key={g} active={f.gain === g} onClick={() => set({ gain: g })}>
                {g ? `+${g} or more` : "Any"}
              </FacetChip>
            ))}
            {activeFacets > 0 && (
              <button type="button" onClick={() => set({ agent: [], type: [], risk: [], checks: "", gain: 0 })} className="ml-auto text-[13px] text-muted-foreground underline-offset-2 hover:text-brick hover:underline">
                Clear filters
              </button>
            )}
          </FacetRow>
        </div>
      )}

      {/* Bulk bar */}
      {selected.size > 0 && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-rule bg-ap-accent px-3 py-2 text-background">
          <span className="text-[14px] font-semibold tabular-nums">{selected.size} selected</span>
          <button type="button" className="text-[13px] underline-offset-2 opacity-80 hover:underline" onClick={() => setSelected(allSelected ? new Set() : new Set(items.map((i) => i.id)))}>
            {allSelected ? "Clear" : `Select all ${items.length}`}
          </button>
          <div className="ml-auto flex flex-wrap gap-2">
            {(f.status === "PENDING" || f.status === "BLOCKED") && (
              <>
                <Button size="sm" variant="secondary" className="h-8" disabled={busy} onClick={() => bulk("approve")} title="Only proposals that passed every check are applied">
                  {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCheck className="mr-1.5 h-4 w-4" />} Approve passing
                  <Kbd className="ml-2">⇧A</Kbd>
                </Button>
                <Button size="sm" variant="destructive" className="h-8" disabled={busy} onClick={() => setBulkReject(true)}>
                  <Trash2 className="mr-1.5 h-4 w-4" /> Reject
                </Button>
              </>
            )}
            <Button size="sm" variant="ghost" className="h-8 text-background hover:bg-background/10 hover:text-background" onClick={() => setSelected(new Set())} aria-label="Clear selection">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Split pane */}
      <div className="grid lg:h-[calc(100vh-260px)] lg:min-h-[560px] lg:grid-cols-[minmax(320px,420px)_1fr]">
        <div className="min-h-0 border-rule lg:border-r">
          {list.isLoading ? (
            <div className="space-y-px p-2">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : list.error ? (
            <div className="p-4">
              <ErrorNote error={list.error} />
            </div>
          ) : items.length ? (
            <VirtualList items={items} openId={openId} selected={selected} onOpen={onOpen} onToggle={toggle} />
          ) : (
            <div className="p-4">
              <Empty title={f.status === "PENDING" ? "Inbox zero" : "Nothing here"}>{f.status === "PENDING" ? "No change is waiting for you. New drafts appear after each run." : "No proposals match these filters."}</Empty>
            </div>
          )}
          {items.length > 0 && (
            <p className="hidden items-center gap-2 border-t border-rule px-3 py-1.5 text-[12px] text-muted-foreground lg:flex">
              <Kbd>J</Kbd>
              <Kbd>K</Kbd> move <Kbd>X</Kbd> select <Kbd>?</Kbd> all shortcuts
              <span className="ml-auto tabular-nums">
                {idx >= 0 ? idx + 1 : 0} / {n(list.data?.total ?? items.length)}
              </span>
            </p>
          )}
        </div>
        <div className="hidden min-h-0 lg:block">
          {openId ? (
            <ProposalDetail id={openId} handlers={handlers} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} editing={editing} setEditing={setEditing} />
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-center">
              <div>
                <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-2 text-[18px]">Pick a proposal</p>
                <p className="text-[14.5px] text-muted-foreground">Or press J to start at the top.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile: detail as a sheet */}
      <MobileDetail openId={openId} onClose={() => onOpen(null)}>
        {openId && <ProposalDetail id={openId} handlers={handlers} rejectOpen={rejectOpen} setRejectOpen={setRejectOpen} editing={editing} setEditing={setEditing} />}
      </MobileDetail>

      <RejectDialog open={bulkReject} count={selected.size} onClose={() => setBulkReject(false)} onReject={(why) => bulk("reject", why)} />
    </div>
  )
}

const flip = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

function FacetRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-14 shrink-0 text-[12.5px] text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

function MobileDetail({ openId, onClose, children }: { openId: string | null; onClose: () => void; children: React.ReactNode }) {
  const [mobile, setMobile] = useState(false)
  useEffect(() => {
    const m = window.matchMedia("(max-width: 1023px)")
    const on = () => setMobile(m.matches)
    on()
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  return (
    <Sheet open={mobile && !!openId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className={cn(AP_PORTAL, "h-[92vh] p-0")}>
        <SheetTitle className="font-bold tracking-[-0.01em] sr-only">Proposal</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  )
}

function VirtualList({ items, openId, selected, onOpen, onToggle }: { items: ProposalRow[]; openId: string | null; selected: Set<string>; onOpen: (id: string) => void; onToggle: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line react-hooks/incompatible-library -- the virtualizer is read fresh every render
  const v = useVirtualizer({ count: items.length, getScrollElement: () => ref.current, estimateSize: () => 76, overscan: 8 })
  const openIdx = items.findIndex((i) => i.id === openId)
  useEffect(() => {
    if (openIdx >= 0) v.scrollToIndex(openIdx, { align: "auto" })
  }, [openIdx, v])
  return (
    <div ref={ref} role="listbox" aria-label="Proposals" className="max-h-[60vh] overflow-y-auto lg:h-[calc(100%-29px)] lg:max-h-none">
      <div style={{ height: v.getTotalSize(), position: "relative" }}>
        {v.getVirtualItems().map((row) => {
          const p = items[row.index]
          const open = p.id === openId
          const sel = selected.has(p.id)
          return (
            <div
              key={p.id}
              role="option"
              aria-selected={open}
              data-index={row.index}
              ref={v.measureElement}
              style={{ position: "absolute", top: 0, left: 0, right: 0, transform: `translateY(${row.start}px)` }}
              className={cn("group flex cursor-pointer gap-2.5 border-b border-rule py-2.5 pl-2 pr-3 transition-colors", open ? "bg-paper-2 shadow-[inset_3px_0_0_var(--color-brick)]" : "hover:bg-paper-2/50", sel && "bg-ap-accent/[0.06]")}
              onClick={() => onOpen(p.id)}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={sel}
                aria-label={`Select ${p.title}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onToggle(p.id)
                }}
                className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-opacity", sel ? "border-ap-accent bg-ap-accent text-ap-accent-fg" : "border-rule opacity-60 group-hover:opacity-100")}
              >
                {sel && <CheckCheck className="h-3 w-3" />}
              </button>
              <span className={cn("mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center", open ? "bg-ap-accent text-ap-accent-fg" : "border border-rule-2 text-foreground")}>
                <AgentIcon id={p.agent} className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-[15px] leading-snug", open ? "font-semibold" : "font-semibold")}>{p.title}</p>
                <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{p.fields.map((x) => x).join(" · ")}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {p.aiAfter - p.aiBefore > p.seoAfter - p.seoBefore ? <DeltaChip label="AI" before={p.aiBefore} after={p.aiAfter} /> : <DeltaChip label="SEO" before={p.seoBefore} after={p.seoAfter} />}
                  {p.status === "PENDING" || p.status === "BLOCKED" ? <RiskBadge risk={p.risk} /> : <StatusPill status={p.status} auto={p.autoApplied} />}
                  {p.fails > 0 && <span className="text-[12px] text-ap-bad">✗ {p.fails}</span>}
                  {p.warns > 0 && <span className="text-[12px] text-muted-foreground">! {p.warns}</span>}
                </div>
              </div>
              <span className="shrink-0 text-[12px] text-muted-foreground">{ago(p.appliedAt ?? p.createdAt)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SavedViews({ f, onApply }: { f: InboxFilters; onApply: (v: Partial<InboxFilters>) => void }) {
  const qc = useQueryClient()
  const key = [...AP_KEY, "views", "inbox"]
  const q = useQuery({ queryKey: key, queryFn: () => fetcher<{ views: SavedView[] }>(`${AP_BASE}/views?scope=inbox`) })
  const save = async () => {
    const name = window.prompt("Name this view")?.trim()
    if (!name) return
    try {
      const { q: _q, ...filters } = f
      void _q
      await api.post(`${AP_BASE}/views`, { scope: "inbox", name, filters })
      toast(`Saved view "${name}"`, "success")
      qc.invalidateQueries({ queryKey: key })
    } catch (e) {
      toast((e as Error).message, "destructive")
    }
  }
  const remove = async (id: string) => {
    try {
      await api.delete(`${AP_BASE}/views?id=${encodeURIComponent(id)}`)
      qc.invalidateQueries({ queryKey: key })
    } catch (e) {
      toast((e as Error).message, "destructive")
    }
  }
  const views = q.data?.views ?? []
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-8">
          <Bookmark className="mr-1.5 h-3.5 w-3.5" /> Views
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(AP_PORTAL, "w-64")}>
        <DropdownMenuLabel className="text-[12.5px] text-muted-foreground">Quick views</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onApply({ status: "PENDING", risk: ["low"], checks: "clean" })}>Safe to bulk approve</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onApply({ status: "PENDING", sort: "gain", gain: 10 })}>Biggest wins first</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onApply({ status: "PENDING", risk: ["high"] })}>Body edits (high risk)</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onApply({ status: "APPLIED", auto: "true", sort: "applied" })}>Applied by autopilot</DropdownMenuItem>
        {views.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[12.5px] text-muted-foreground">Saved</DropdownMenuLabel>
            {views.map((v) => (
              <DropdownMenuItem key={v.id} onSelect={() => onApply(v.filters)} className="justify-between">
                <span className="truncate">{v.name}</span>
                <button
                  type="button"
                  aria-label={`Delete view ${v.name}`}
                  className="text-muted-foreground hover:text-brick"
                  onClick={(e) => {
                    e.stopPropagation()
                    e.preventDefault()
                    remove(v.id)
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuItem>
            ))}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={save}>
          <Bookmark className="mr-2 h-3.5 w-3.5" /> Save current filters…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
