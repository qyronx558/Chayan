"use client"

import { useEffect, useMemo, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { ArrowDownUp, ChevronLeft, ChevronRight, Loader2, Pin, PinOff, Rocket, Search, Trash2, X } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { AGENTS } from "@/lib/seo-agent/registry"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ago, n, typeLabel } from "../shared"
import { AP_BASE, AP_KEY, useAp } from "./data"
import { CARD, AgentBadge, Button, Empty, ErrorNote, NUM, PathLink, Score, StatusPill, TD, TH, selectCls } from "./ui"

/** The work queue, ranked by expected gain. Server-side filters and paging, so it scales to any size. */

interface TaskRow {
  id: string
  agent: string
  entityType: string
  entityId: string
  status: string
  priority: number
  pinned: boolean
  reasons: string[]
  source: string
  attempts: number
  error: string | null
  createdAt: string
  page: { title: string; path: string; seoScore: number; aiScore: number; views7d: number; gscImpressions: number; gscPosition: number | null } | null
}

const STATUSES = [
  ["QUEUED", "Queued"],
  ["RUNNING", "Running"],
  ["BATCHED", "In batch"],
  ["FAILED", "Failed"],
  ["SKIPPED", "Skipped"],
  ["all", "All"],
] as const

export function QueueTable() {
  const [status, setStatusRaw] = useState("QUEUED")
  const [agent, setAgentRaw] = useState("")
  const [type, setTypeRaw] = useState("")
  const [sort, setSortRaw] = useState("priority")
  const [qText, setQText] = useState("")
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<Set<string>>(new Set())
  // Any filter change starts again at page 1 with nothing selected.
  const refilter =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v)
      setPage(1)
      setSel(new Set())
    }
  const setStatus = refilter(setStatusRaw)
  const setAgent = refilter(setAgentRaw)
  const setType = refilter(setTypeRaw)
  const setSort = refilter(setSortRaw)
  useEffect(() => {
    const t = setTimeout(() => {
      if (qText === q) return
      setQ(qText)
      setPage(1)
      setSel(new Set())
    }, 300)
    return () => clearTimeout(t)
  }, [qText, q])

  const params = useMemo(() => new URLSearchParams({ status, sort, page: String(page), size: "50", ...(agent ? { agent } : {}), ...(type ? { type } : {}), ...(q ? { q } : {}) }).toString(), [status, sort, page, agent, type, q])
  const r = useQuery({
    queryKey: [...AP_KEY, "tasks", params],
    queryFn: () => fetcher<{ total: number; page: number; size: number; counts: Record<string, number>; tasks: TaskRow[] }>(`${AP_BASE}/tasks?${params}`),
    placeholderData: keepPreviousData,
  })
  const bulk = useAp<{ action: "pin" | "unpin" | "remove" | "boost"; ids: string[] }, { done: number }>("post", `${AP_BASE}/tasks/bulk`, (res, b) => {
    setSel(new Set())
    return `${res.done} task(s) ${b.action === "remove" ? "removed" : b.action === "boost" ? "moved to the top" : b.action === "pin" ? "pinned to the next run" : "unpinned"}`
  })

  const tasks = r.data?.tasks ?? []
  const pages = r.data ? Math.max(1, Math.ceil(r.data.total / r.data.size)) : 1
  const maxP = Math.max(1, ...tasks.map((t) => t.priority))
  const all = tasks.length > 0 && tasks.every((t) => sel.has(t.id))
  const ids = [...sel]

  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center gap-2 border-b border-rule px-3 py-2.5">
        <div className="flex flex-wrap gap-1">
          {STATUSES.map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setStatus(v)}
              aria-pressed={status === v}
              className={cn("h-9 border px-3.5 text-[14px] font-semibold transition-colors", status === v ? "border-foreground bg-foreground text-background" : "border-rule bg-background hover:border-rule-2 hover:bg-paper-2")}
            >
              {l}
              {v !== "all" && <span className="ml-1.5 tabular-nums opacity-70">{n(r.data?.counts[v] ?? 0)}</span>}
            </button>
          ))}
        </div>
        <div className="relative ml-auto min-w-[180px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Search page" className="h-8 pl-8 text-[14.5px]" />
        </div>
        <select aria-label="Agent" className={cn(selectCls, "h-8")} value={agent} onChange={(e) => setAgent(e.target.value)}>
          <option value="">All agents</option>
          {AGENTS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
        <select aria-label="Type" className={cn(selectCls, "h-8")} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {SEO_ENTITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {typeLabel(t)}
            </option>
          ))}
        </select>
        {r.isFetching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      {sel.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-ap-accent px-3 py-2 text-background">
          <span className="text-[14px] font-semibold tabular-nums">{sel.size} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" className="h-8" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "pin", ids })}>
              <Pin className="mr-1.5 h-3.5 w-3.5" /> Pin to next run
            </Button>
            <Button size="sm" variant="secondary" className="h-8" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "boost", ids })}>
              <Rocket className="mr-1.5 h-3.5 w-3.5" /> Move to top
            </Button>
            <Button size="sm" variant="secondary" className="h-8" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "unpin", ids })}>
              <PinOff className="mr-1.5 h-3.5 w-3.5" /> Unpin
            </Button>
            <Button size="sm" variant="destructive" className="h-8" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "remove", ids })}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
            </Button>
            <Button size="sm" variant="ghost" className="h-8 text-background hover:bg-background/10 hover:text-background" onClick={() => setSel(new Set())} aria-label="Clear selection">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {r.isLoading ? (
        <div className="space-y-px p-3">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : r.error ? (
        <div className="p-4">
          <ErrorNote error={r.error} />
        </div>
      ) : !tasks.length ? (
        <div className="p-4">
          <Empty title="Queue is empty">Triage fills it at the start of every run with the pages where a fix gains the most. You can also queue pages from the Inventory.</Empty>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-[14.5px]">
            <thead>
              <tr>
                <th className={cn(TH, "w-8")}>
                  <input type="checkbox" aria-label="Select all on this page" checked={all} onChange={() => setSel(all ? new Set() : new Set(tasks.map((t) => t.id)))} className="h-4 w-4 accent-[var(--ap-accent)]" />
                </th>
                <th className={TH}>
                  <SortBtn active={sort === "priority"} onClick={() => setSort("priority")}>
                    Priority
                  </SortBtn>
                </th>
                <th className={TH}>Page</th>
                <th className={TH}>Agent</th>
                <th className={TH}>Why</th>
                <th className={cn(TH, "text-right")}>Scores</th>
                <th className={cn(TH, "text-right")}>Impr.</th>
                <th className={TH}>
                  <SortBtn active={sort === "newest"} onClick={() => setSort(sort === "newest" ? "oldest" : "newest")}>
                    Added
                  </SortBtn>
                </th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id} className={cn("transition-colors hover:bg-paper-2/50", sel.has(t.id) && "bg-paper-2/70")}>
                  <td className={TD}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${t.page?.title ?? t.entityId}`}
                      checked={sel.has(t.id)}
                      onChange={() =>
                        setSel((s) => {
                          const x = new Set(s)
                          if (x.has(t.id)) x.delete(t.id)
                          else x.add(t.id)
                          return x
                        })
                      }
                      className="h-4 w-4 accent-[var(--ap-accent)]"
                    />
                  </td>
                  <td className={cn(TD, "w-36")}>
                    <div className="flex items-center gap-2">
                      {t.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-ap-bad" aria-label="Pinned" />}
                      <span className="h-1.5 flex-1 bg-paper-2" aria-hidden>
                        <span className="block h-full bg-ap-accent" style={{ width: `${Math.max(3, (t.priority / maxP) * 100)}%` }} />
                      </span>
                      <span className="w-10 text-right text-[13px] tabular-nums">{t.priority.toFixed(1)}</span>
                    </div>
                  </td>
                  <td className={cn(TD, "max-w-[280px]")}>
                    <p className="truncate font-semibold">{t.page?.title ?? t.entityId}</p>
                    {t.page && <PathLink path={t.page.path} className="text-[12.5px] text-muted-foreground" />}
                    {t.error && <p className="truncate text-[12.5px] text-ap-bad" title={t.error}>{t.error}</p>}
                  </td>
                  <td className={TD}>
                    <div className="flex flex-col gap-1">
                      <AgentBadge id={t.agent} />
                      {status === "all" && <StatusPill status={t.status} />}
                    </div>
                  </td>
                  <td className={cn(TD, "max-w-[220px]")}>
                    <p className="line-clamp-2 text-[13.5px] text-muted-foreground">{t.reasons.join(" · ") || t.source}</p>
                  </td>
                  <td className={cn(TD, "text-right")}>
                    {t.page ? (
                      <span className="inline-flex gap-1">
                        <Score value={t.page.seoScore} label="SEO" />
                        <Score value={t.page.aiScore} label="AI" />
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className={cn(TD, NUM)}>{t.page ? n(t.page.gscImpressions) : "-"}</td>
                  <td className={cn(TD, "text-[13px] text-muted-foreground")}>
                    {ago(t.createdAt)}
                    {t.attempts > 0 && <span className="block">{t.attempts} tries</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r.data && r.data.total > r.data.size && (
        <div className="flex items-center justify-between border-t border-rule px-3 py-2 text-[13.5px] text-muted-foreground">
          <span className="tabular-nums">
            {n((page - 1) * 50 + 1)}–{n(Math.min(page * 50, r.data.total))} of {n(r.data.total)}
          </span>
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" className="h-8 w-8" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function SortBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}>
      {children}
      <ArrowDownUp className="h-3 w-3" />
    </button>
  )
}
