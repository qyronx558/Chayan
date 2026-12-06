"use client"

import { useCallback, useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Activity, Command as CommandIcon, Gauge, History, Inbox, Keyboard, ListOrdered, Play, Power, Settings2, FlaskConical, Rocket, FileSearch } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { AGENTS } from "@/lib/seo-agent/registry"
import type { AgentId } from "@/lib/seo-agent/types"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { TooltipProvider } from "@/components/ui/tooltip"
import { n } from "../shared"
import { AP_BASE, useAp, useOverview, type InboxFilters, type ProposalRow } from "./data"
import { MissionControl } from "./MissionControl"
import { ReviewInbox } from "./ReviewInbox"
import { QueueTable } from "./QueueTable"
import { HistoryView } from "./HistoryView"
import { RunsView } from "./RunsView"
import { ControlsView } from "./ControlsView"
import { useRunController } from "./RunControls"
import { AP_PORTAL, AgentIcon, Kbd } from "./ui"

/**
 * The Autopilot workspace inside the Search Desk. Views switch from a sub-nav with
 * live counts; the view, filters and open proposal live in the URL so links can be shared.
 */

export type ApView = "mission" | "inbox" | "queue" | "history" | "runs" | "controls"

const VIEWS: { id: ApView; label: string; icon: typeof Gauge; key: string }[] = [
  { id: "mission", label: "Mission control", icon: Gauge, key: "1" },
  { id: "inbox", label: "Review", icon: Inbox, key: "2" },
  { id: "queue", label: "Queue", icon: ListOrdered, key: "3" },
  { id: "history", label: "History", icon: History, key: "4" },
  { id: "runs", label: "Runs", icon: Activity, key: "5" },
  { id: "controls", label: "Controls", icon: Settings2, key: "6" },
]

interface UrlState {
  view: ApView
  open: string | null
  filter: Partial<InboxFilters>
}

function readUrl(): UrlState {
  if (typeof window === "undefined") return { view: "mission", open: null, filter: {} }
  const sp = new URLSearchParams(window.location.search)
  const view = (VIEWS.find((v) => v.id === sp.get("ap"))?.id ?? "mission") as ApView
  const filter: Partial<InboxFilters> = {}
  if (sp.get("status")) filter.status = sp.get("status")!
  if (sp.get("agent")) filter.agent = sp.get("agent")!.split(",")
  if (sp.get("outcome")) filter.outcome = sp.get("outcome")!
  return { view, open: sp.get("open"), filter }
}

function writeUrl(s: UrlState) {
  const sp = new URLSearchParams(window.location.search)
  for (const k of ["ap", "open", "status", "agent", "outcome"]) sp.delete(k)
  sp.set("tab", "autopilot")
  if (s.view !== "mission") sp.set("ap", s.view)
  if (s.open) sp.set("open", s.open)
  if (s.filter.status) sp.set("status", s.filter.status)
  if (s.filter.agent?.length) sp.set("agent", s.filter.agent.join(","))
  if (s.filter.outcome) sp.set("outcome", s.filter.outcome)
  window.history.replaceState(null, "", `${window.location.pathname}?${sp.toString()}`)
}

export function AutopilotTab() {
  const [s, setS] = useState<UrlState>(() => readUrl())
  const [filterKey, setFilterKey] = useState(0)
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const runs = useRunController()
  const overview = useOverview()
  const ov = overview.data && overview.data.migrated ? overview.data : null

  useEffect(() => writeUrl(s), [s])

  const navigate = useCallback((view: ApView, f?: Record<string, string>) => {
    const filter: Partial<InboxFilters> = {}
    if (f?.status) filter.status = f.status
    if (f?.agent) filter.agent = f.agent.split(",")
    if (f?.outcome) filter.outcome = f.outcome
    setS({ view, open: f?.open ?? null, filter })
    setFilterKey((k) => k + 1)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }, [])
  const setOpen = useCallback((open: string | null) => setS((x) => (x.open === open ? x : { ...x, open })), [])

  // Global keys: Ctrl+K palette, ? help, g+1..6 views.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPalette((p) => !p)
        return
      }
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (document.querySelector("[role=dialog][data-state=open]")) return
      if (e.key === "?") {
        e.preventDefault()
        setHelp(true)
        return
      }
      const v = VIEWS.find((x) => x.key === e.key)
      if (v && e.shiftKey === false) {
        e.preventDefault()
        navigate(v.id)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [navigate])

  const badge: Partial<Record<ApView, { value: number; alert?: boolean }>> = ov
    ? { inbox: { value: ov.pipeline.pending, alert: ov.pipeline.pending > 0 }, queue: { value: ov.pipeline.queued }, runs: { value: ov.pipeline.running } }
    : {}

  return (
    <TooltipProvider delayDuration={200}>
      {/* `.ap` scope: desk material with the workspace type scale (see globals.css). */}
      <div className="ap">
        <div className="space-y-6">
          {/* Sub-nav: pill track with live counts */}
          <nav aria-label="Autopilot" className="flex flex-wrap items-center gap-3">
            <div className="flex min-w-0 flex-1 overflow-x-auto border-2 border-foreground bg-background [scrollbar-width:none]">
              {VIEWS.map((v) => {
                const active = s.view === v.id
                const b = badge[v.id]
                const Icon = v.icon
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => navigate(v.id)}
                    aria-current={active ? "page" : undefined}
                    title={`${v.label} (press ${v.key})`}
                    className={cn(
                      "relative flex h-12 shrink-0 items-center gap-2 px-4 text-[15.5px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)] [&:not(:first-child)]:border-l [&:not(:first-child)]:border-rule",
                      active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-paper-2 hover:text-foreground"
                    )}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden />
                    {v.label}
                    {b && b.value > 0 && (
                      <span className={cn("min-w-6 px-1.5 py-0.5 text-center text-[13px] font-bold tabular-nums", active ? "bg-background text-foreground" : b.alert ? "bg-brick text-brick-ink" : "bg-paper-3 text-foreground")}>
                        {b.value > 999 ? "999+" : n(b.value)}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              onClick={() => setPalette(true)}
              className="hidden h-12 min-w-[260px] items-center gap-2.5 border-2 border-rule-2 bg-background px-4 text-[15px] font-semibold text-muted-foreground transition-colors hover:border-rule-2 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)] md:flex"
            >
              <CommandIcon className="h-4 w-4" /> Search & commands
              <span className="ml-auto flex gap-1">
                <Kbd>Ctrl</Kbd>
                <Kbd>K</Kbd>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setHelp(true)}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="hidden h-12 w-12 items-center justify-center border-2 border-rule-2 bg-background text-muted-foreground hover:border-rule-2 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)] md:flex"
            >
              <Keyboard className="h-5 w-5" />
            </button>
          </nav>

          {s.view === "mission" && <MissionControl onNavigate={navigate} onRun={runs.start} />}
          {s.view === "inbox" && <ReviewInbox key={filterKey} initial={s.filter} openId={s.open} onOpen={setOpen} />}
          {s.view === "queue" && <QueueTable />}
          {s.view === "history" && <HistoryView key={filterKey} initial={s.filter} openId={s.open} onOpen={setOpen} />}
          {s.view === "runs" && <RunsView />}
          {s.view === "controls" && <ControlsView />}
        </div>

        {runs.element}
        <Palette open={palette} onOpenChange={setPalette} onNavigate={navigate} onRun={runs.start} enabled={ov?.settings.enabled ?? false} onHelp={() => setHelp(true)} />
        <ShortcutSheet open={help} onOpenChange={setHelp} />
      </div>
    </TooltipProvider>
  )
}

// ── Command palette ───────────────────────────────────────────────────────────

function Palette({ open, onOpenChange, onNavigate, onRun, enabled, onHelp }: { open: boolean; onOpenChange: (o: boolean) => void; onNavigate: (v: ApView, f?: Record<string, string>) => void; onRun: (m: "estimate" | "inline" | "dry", agents?: AgentId[]) => void; enabled: boolean; onHelp: () => void }) {
  const [search, setSearch] = useState("")
  const [debounced, setDebounced] = useState("")
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250)
    return () => clearTimeout(t)
  }, [search])
  const pages = useQuery({
    queryKey: ["admin-seo", "autopilot", "palette", debounced],
    queryFn: () => fetcher<{ items: ProposalRow[] }>(`${AP_BASE}/proposals?status=PENDING,BLOCKED,APPLIED&q=${encodeURIComponent(debounced)}&limit=10`),
    enabled: open && debounced.length >= 2,
  })
  const toggle = useAp<{ enabled: boolean }>("patch", `${AP_BASE}/settings`, (_r, b) => (b.enabled ? "Autopilot switched on" : "Autopilot stopped"))
  const run = (fn: () => void) => {
    onOpenChange(false)
    setSearch("")
    fn()
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(AP_PORTAL, "max-w-2xl overflow-hidden p-0")}>
        <DialogTitle className="font-bold tracking-[-0.01em] sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">Jump to a view, run an agent or find a page</DialogDescription>
        <Command className="bg-background [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[12.5px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]]:border-b [&_[cmdk-input-wrapper]]:border-foreground [&_[cmdk-input-wrapper]]:px-4 [&_[cmdk-input]]:h-14 [&_[cmdk-input]]:text-[16px] [&_[cmdk-item]]:gap-1 [&_[cmdk-item]]: [&_[cmdk-item]]:px-3 [&_[cmdk-item]]:py-2.5 [&_[cmdk-item]]:text-[15px] [&_[cmdk-item]]:font-semibold [&_[cmdk-item][data-selected=true]]:bg-foreground [&_[cmdk-item][data-selected=true]]:text-background [&_[cmdk-item]_svg]:h-[18px] [&_[cmdk-item]_svg]:w-[18px]">
      <CommandInput placeholder="Jump to a view, run an agent, find a page…" value={search} onValueChange={setSearch} />
      <CommandList className="max-h-[460px] pb-2">
        <CommandEmpty>{debounced.length >= 2 && pages.isFetching ? "Searching…" : "Nothing found."}</CommandEmpty>
        {(pages.data?.items.length ?? 0) > 0 && (
          <CommandGroup heading="Proposals">
            {pages.data!.items.map((p) => (
              <CommandItem key={p.id} value={`page ${p.title} ${p.path}`} onSelect={() => run(() => onNavigate(p.status === "APPLIED" ? "history" : "inbox", { status: p.status, open: p.id }))}>
                <FileSearch className="mr-2" />
                <span className="truncate">{p.title}</span>
                <CommandShortcut>{p.status.toLowerCase()}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Go to">
          {VIEWS.map((v) => (
            <CommandItem key={v.id} value={`go ${v.label}`} onSelect={() => run(() => onNavigate(v.id))}>
              <v.icon className="mr-2" />
              {v.label}
              <CommandShortcut>{v.key}</CommandShortcut>
            </CommandItem>
          ))}
          <CommandItem value="go blocked drafts" onSelect={() => run(() => onNavigate("inbox", { status: "BLOCKED" }))}>
            <Inbox className="mr-2" /> Blocked drafts
          </CommandItem>
          <CommandItem value="go regressed lost traffic" onSelect={() => run(() => onNavigate("history", { outcome: "regressed" }))}>
            <History className="mr-2" /> Changes that lost traffic
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Run">
          <CommandItem value="run quick all agents" onSelect={() => run(() => onRun("inline"))}>
            <Play className="mr-2" /> Quick run (5 pages)
          </CommandItem>
          <CommandItem value="run dry test" onSelect={() => run(() => onRun("dry"))}>
            <FlaskConical className="mr-2" /> Dry run (save nothing)
          </CommandItem>
          <CommandItem value="run background estimate cost github" onSelect={() => run(() => onRun("estimate"))}>
            <Rocket className="mr-2" /> Full run in background…
          </CommandItem>
          {AGENTS.map((a) => (
            <CommandItem key={a.id} value={`run agent ${a.label}`} onSelect={() => run(() => onRun("inline", [a.id]))}>
              <AgentIcon id={a.id} className="mr-2" /> Run {a.label} only
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Autopilot">
          <CommandItem value={enabled ? "stop pause autopilot kill switch" : "start switch on autopilot"} onSelect={() => run(() => toggle.mutate({ enabled: !enabled }))}>
            <Power className="mr-2" /> {enabled ? "Stop autopilot" : "Switch autopilot on"}
          </CommandItem>
          <CommandItem value="keyboard shortcuts help" onSelect={() => run(onHelp)}>
            <Keyboard className="mr-2" /> Keyboard shortcuts
            <CommandShortcut>?</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

// ── Shortcut sheet ────────────────────────────────────────────────────────────

const SHORTCUTS: { group: string; keys: [string[], string][] }[] = [
  {
    group: "Anywhere in Autopilot",
    keys: [
      [["Ctrl", "K"], "Search & commands"],
      [["1", "…", "6"], "Switch view"],
      [["?"], "This sheet"],
    ],
  },
  {
    group: "Review inbox",
    keys: [
      [["J"], "Next proposal"],
      [["K"], "Previous proposal"],
      [["A"], "Approve (then opens the next)"],
      [["E"], "Edit the draft"],
      [["R"], "Reject with a reason"],
      [["X"], "Select / unselect"],
      [["Shift", "A"], "Approve selected (passing only)"],
      [["/"], "Search"],
      [["Esc"], "Clear selection"],
    ],
  },
  {
    group: "Controls",
    keys: [[["Ctrl", "S"], "Save changes"]],
  },
]

function ShortcutSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(AP_PORTAL, "max-w-lg p-6")}>
        <DialogTitle className="font-bold tracking-[-0.01em] flex items-center gap-2 text-[22px]">
          <Keyboard className="h-5 w-5" /> Keyboard shortcuts
        </DialogTitle>
        <DialogDescription className="sr-only">Every shortcut in the autopilot workspace</DialogDescription>
        <div className="space-y-4">
          {SHORTCUTS.map((g) => (
            <section key={g.group}>
              <h4 className="mb-1.5 border-b border-rule pb-1 text-[13px] font-semibold text-muted-foreground">{g.group}</h4>
              <ul className="space-y-1.5">
                {g.keys.map(([k, label]) => (
                  <li key={label} className="flex items-center justify-between gap-4 text-[15px]">
                    {label}
                    <span className="flex gap-1">
                      {k.map((x, i) => (x === "…" ? <span key={i} className="text-muted-foreground">…</span> : <Kbd key={i}>{x}</Kbd>))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
