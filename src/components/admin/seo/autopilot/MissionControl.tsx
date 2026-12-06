"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { Activity as ActivityIcon, ArrowRight, Bot, ChevronDown, Workflow, Cpu, FlaskConical, Play, Rocket, Settings2, ShieldCheck, TriangleAlert, Zap } from "lucide-react"
import { cn } from "@/lib/utils"
import { AGENT_BY_ID, AGENTS } from "@/lib/seo-agent/registry"
import type { AgentId, AgentMode } from "@/lib/seo-agent/types"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { ago, issueLabel, n, pct } from "../shared"
import { AP_BASE, inr, inrSmall, useAp, useOverview, type AgentStat, type OverviewResponse } from "./data"
import { AP_PORTAL, AgentBadge, CARD, Pill, AgentIcon, Button, DeltaChip, EligibilityRing, Empty, ErrorNote, Figure, FigureStrip, Kbd, KillSwitch, ModeSwitch, Notice, OutcomeBadge, RadialMeter, Section, Sparkline, StackBar, StatusPill, SubHead, Tag } from "./ui"
import type { RunMode } from "./RunControls"
import type { ApView } from "./AutopilotTab"

type Loaded = Extract<OverviewResponse, { migrated: true }>

export function MissionControl({ onNavigate, onRun }: { onNavigate: (v: ApView, filter?: Record<string, string>) => void; onRun: (m: RunMode, agents?: AgentId[]) => void }) {
  const q = useOverview()
  if (q.isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-28" />
        <Skeleton className="h-24" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      </div>
    )
  }
  if (q.error) return <ErrorNote error={q.error} />
  const d = q.data
  if (!d) return null
  if (!d.migrated) {
    return (
      <Empty title="Autopilot tables are not set up yet">
        Run <code className="font-mono">npx prisma migrate deploy</code> (the release workflows do this on their own), then reload.
      </Empty>
    )
  }
  return (
    <div className="space-y-6">
      <HeroBar d={d} onRun={onRun} onNavigate={onNavigate} />
      <Kpis d={d} onNavigate={onNavigate} />
      <Pipeline d={d} onNavigate={onNavigate} />
      <AgentGrid d={d} onNavigate={onNavigate} onRun={onRun} />
      <Activity d={d} onNavigate={onNavigate} />
    </div>
  )
}

// ── Hero: kill switch, status, run ────────────────────────────────────────────

function HeroBar({ d, onRun, onNavigate }: { d: Loaded; onRun: (m: RunMode) => void; onNavigate: (v: ApView) => void }) {
  const s = d.settings
  const [confirm, setConfirm] = useState<null | boolean>(null)
  const save = useAp<{ enabled: boolean }>("patch", `${AP_BASE}/settings`, (_r, b) => (b.enabled ? "Autopilot is on. It works inside the next scheduled window." : "Autopilot stopped. Nothing will run until you switch it back on."))
  const last = d.lastRun
  const activeAgents = AGENTS.filter((a) => s.modes[a.id] !== "off").length
  const auto = AGENTS.filter((a) => s.modes[a.id] === "autopilot").length

  return (
    <section className={cn("relative overflow-hidden border-2 bg-background", s.enabled ? "border-foreground" : "border-brick")}>
      <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <div className={cn("hidden h-16 w-16 shrink-0 items-center justify-center sm:flex", s.enabled ? "bg-foreground text-background" : "bg-brick text-brick-ink")}>
            <Cpu className="h-7 w-7" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[28px] font-bold leading-tight text-foreground">{s.enabled ? "Autopilot is running" : "Autopilot is stopped"}</h2>
              {s.enabled ? <Pill tone="good">Live</Pill> : <Pill tone="bad">Off</Pill>}
              {s.enabled && <Tag tone="solid">{auto ? `${auto} on autopilot` : "Proposals only"}</Tag>}
            </div>
            <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              {s.enabled
                ? `${activeAgents} of ${AGENTS.length} agents working. Every change passes fact, policy and score checks; ${auto ? "agents that earned autopilot apply clean changes on their own, the rest wait for you." : "every change waits for your approval."}`
                : "No agent drafts, applies or spends anything. Switch on to let agents work inside the scheduled windows."}
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14.5px] font-semibold text-muted-foreground">
              <span>
                Next run: <span className="text-foreground">{d.nextRunAt ? `${new Date(d.nextRunAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} (${ago(d.nextRunAt)})` : s.enabled ? "schedule off" : "-"}</span>
              </span>
              <span aria-hidden>·</span>
              <button type="button" className="hover:text-brick" onClick={() => onNavigate("runs")}>
                Last run: <span className="text-foreground">{last ? `${ago(last.startedAt)} · ${last.proposed} drafted, ${last.applied} applied` : "never"}</span>
              </button>
              <span aria-hidden>·</span>
              <span>
                Model <span className="text-foreground">{s.draftModel ?? "site default"}</span>
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <KillSwitch on={s.enabled} disabled={save.isPending} onToggle={() => setConfirm(!s.enabled)} />
          <RunButton onRun={onRun} dispatch={d.dispatchConfigured} />
        </div>
      </div>
      {(!d.llmConfigured || !d.dispatchConfigured) && (
        <div className="space-y-2 border-t border-rule bg-paper-2/40 px-5 py-4 sm:px-6">
          {!d.llmConfigured && (
            <Notice tone="alert" icon={<TriangleAlert className="h-4 w-4" />}>
              No Gemini key: only the free agents (links, freshness) can work. Add one in <b>Settings → Connections</b>.
            </Notice>
          )}
          {!d.dispatchConfigured && (
            <Notice icon={<Zap className="h-4 w-4" />}>
              Background runs from this panel need <code className="text-[13.5px]">INGEST_GITHUB_TOKEN</code>. Scheduled runs and small runs here work without it.
            </Notice>
          )}
        </div>
      )}
      <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className={cn(AP_PORTAL, "max-w-md p-6")}>
          <DialogTitle className="font-bold tracking-[-0.01em] text-[22px]">{confirm ? "Switch autopilot on?" : "Stop autopilot?"}</DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed">
            {confirm ? (
              <>
                Agents start drafting in the next scheduled window, within your budget of <b>{inr(s.monthlyBudgetInr)}</b> a month and <b>{s.maxTasksPerRun}</b> pages a run.{" "}
                {auto ? `${auto} agent(s) may apply clean changes on their own.` : "Every change will wait for your approval."}
              </>
            ) : (
              <>Every run stops before doing anything, including scheduled ones. Drafts already waiting stay in your inbox and live changes stay live.</>
            )}
          </DialogDescription>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant={confirm ? "default" : "destructive"}
              onClick={() => {
                save.mutate({ enabled: !!confirm })
                setConfirm(null)
              }}
            >
              {confirm ? "Switch on" : "Stop autopilot"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export function RunButton({ onRun, dispatch, disabled }: { onRun: (m: RunMode) => void; dispatch: boolean; disabled?: boolean }) {
  return (
    <div className="inline-flex">
      <Button disabled={disabled} onClick={() => onRun(dispatch ? "estimate" : "inline")} className="shadow-none">
        <Play className="mr-1.5 h-4 w-4" /> Run now
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button disabled={disabled} className="border-l border-background/30 px-3 shadow-none" aria-label="More run options">
            <ChevronDown className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={cn(AP_PORTAL, "w-80 p-1.5")}>
          <DropdownMenuLabel className="text-[13px] font-bold uppercase tracking-wide text-muted-foreground">Start a run</DropdownMenuLabel>
          <DropdownMenuItem disabled={!dispatch} onSelect={() => onRun("estimate")} className="items-start gap-2 py-2">
            <Rocket className="mt-0.5 h-4 w-4" />
            <span>
              <span className="block font-semibold">Full run in background…</span>
              <span className="block text-[13.5px] text-muted-foreground">See the cost first, then run on GitHub (shards)</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onRun("inline")} className="items-start gap-2 py-2">
            <Play className="mt-0.5 h-4 w-4" />
            <span>
              <span className="block font-semibold">Quick run here (5 pages)</span>
              <span className="block text-[13.5px] text-muted-foreground">Drafts land in your inbox in about a minute</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onRun("dry")} className="items-start gap-2 py-2">
            <FlaskConical className="mt-0.5 h-4 w-4" />
            <span>
              <span className="block font-semibold">Dry run (5 pages)</span>
              <span className="block text-[13.5px] text-muted-foreground">Draft and check, save nothing: try new settings safely</span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

// ── KPIs ──────────────────────────────────────────────────────────────────────

function Kpis({ d, onNavigate }: { d: Loaded; onNavigate: (v: ApView, f?: Record<string, string>) => void }) {
  const k = d.kpis
  const share = k.budgetInr ? k.spentInr / k.budgetInr : 0
  return (
    <div className={cn(CARD, "grid gap-px overflow-hidden bg-rule lg:grid-cols-[1fr_auto]")}>
      <FigureStrip cols={4} className="border-y-0">
        <button type="button" onClick={() => onNavigate("history")} className="text-left transition-colors hover:bg-paper-2/60">
          <Figure
            label="Changes live (30 days)"
            value={
              <span className="flex items-end gap-3">
                {n(k.applied30d)}
                <span className="mb-1">
                  <Sparkline values={k.dailyApplied} label="Changes applied per day" width={84} height={24} />
                </span>
              </span>
            }
            note={`${n(d.pipeline.pending)} waiting for you`}
          />
        </button>
        <Figure label="Average score lift" value={<span className="tabular-nums">+{k.seoLift}</span>} note={`SEO · AI readiness +${k.aiLift}`} />
        <Figure
          label="Click lift (measured)"
          value={k.clickLift === null ? "-" : `${k.clickLift >= 0 ? "+" : ""}${pct(k.clickLift)}`}
          alert={k.clickLift !== null && k.clickLift < 0}
          note={k.measured ? `${k.improved} of ${k.measured} changes improved` : `Measured ${d.settings.measureDays} days after each change`}
        />
        <Figure label="Approval rate" value={k.approvalRate === null ? "-" : pct(k.approvalRate)} note="Your decisions, last 30 days" />
      </FigureStrip>
      <div className="flex items-center gap-5 bg-background px-6 py-5">
        <RadialMeter value={k.spentInr} max={k.budgetInr} label="Monthly AI budget used" size={80} stroke={8}>
          <span className="text-[16px] font-bold tabular-nums">{Math.round(share * 100)}%</span>
        </RadialMeter>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-muted-foreground">AI spend this month</p>
          <p className={cn("mt-1 font-display text-[34px] font-bold leading-none tabular-nums", share >= 0.8 ? "text-ap-bad" : "text-foreground")}>{inrSmall(k.spentInr)}</p>
          <p className="mt-2 text-[13.5px] text-muted-foreground">
            of {inr(k.budgetInr)} · {n(k.callsMonth)} calls · {(k.tokensMonth / 1000).toFixed(0)}k tokens
          </p>
        </div>
      </div>
    </div>
  )
}

// ── Pipeline ──────────────────────────────────────────────────────────────────

function Pipeline({ d, onNavigate }: { d: Loaded; onNavigate: (v: ApView, f?: Record<string, string>) => void }) {
  const p = d.pipeline
  const stages: { key: string; label: string; value: number; note: string; go: () => void; alert?: boolean }[] = [
    { key: "queued", label: "Queued", value: p.queued, note: "ranked by gain", go: () => onNavigate("queue") },
    { key: "running", label: "Drafting", value: p.running, note: "in a run or batch", go: () => onNavigate("runs") },
    { key: "blocked", label: "Blocked", value: p.blocked, note: "failed a check", go: () => onNavigate("inbox", { status: "BLOCKED" }), alert: p.blocked > 0 },
    { key: "pending", label: "Awaiting you", value: p.pending, note: "passed every check", go: () => onNavigate("inbox", { status: "PENDING" }), alert: p.pending > 0 },
    { key: "applied", label: "Live", value: p.applied, note: "on the site", go: () => onNavigate("history") },
    { key: "measured", label: "Measured", value: p.measured, note: "outcome known", go: () => onNavigate("history", { outcome: "improved" }) },
  ]
  const max = Math.max(1, ...stages.map((s) => s.value))
  return (
    <Section icon={<Workflow />} title="Pipeline" description="Every change travels left to right. Nothing reaches the site without passing the checks; click a stage to open it." flush>
      <ol className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-3 sm:px-6 xl:grid-cols-6">
        {stages.map((s, i) => (
          <li key={s.key}>
            <button type="button" onClick={s.go} className={cn("group relative block h-full w-full border px-4 py-4 text-left transition-all focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]", s.alert && s.key === "blocked" ? "border-brick bg-ap-bad-soft" : s.alert && s.key === "pending" ? "border-2 border-foreground bg-background" : "border-rule-2 bg-background hover:bg-paper-2")}>
              <span className="flex items-center justify-between text-[14px] font-bold text-muted-foreground">
                <span>
                  {i + 1}. {s.label}
                </span>
                <ArrowRight aria-hidden className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
              </span>
              <span className={cn("mt-2 block font-display text-[36px] font-bold leading-none tabular-nums", s.alert && s.key === "blocked" ? "text-ap-bad" : "text-foreground")}>{n(s.value)}</span>
              <span className="mt-3 block h-1 overflow-hidden bg-paper-3">
                <motion.span
                  className={cn("block h-full", s.key === "blocked" ? "bg-brick" : s.key === "applied" || s.key === "measured" ? "bg-ap-good" : "bg-foreground")}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(2, (s.value / max) * 100)}%` }}
                  transition={{ duration: 0.6, delay: i * 0.05 }}
                />
              </span>
              <span className="mt-2 block text-[13.5px] text-muted-foreground">{s.note}</span>
            </button>
          </li>
        ))}
      </ol>
    </Section>
  )
}

// ── Agents ────────────────────────────────────────────────────────────────────

function AgentGrid({ d, onNavigate, onRun }: { d: Loaded; onNavigate: (v: ApView, f?: Record<string, string>) => void; onRun: (m: RunMode, agents?: AgentId[]) => void }) {
  const [open, setOpen] = useState<AgentId | null>(null)
  const save = useAp<{ modes: Partial<Record<AgentId, AgentMode>> }>("patch", `${AP_BASE}/settings`, (_r, b) => {
    const [id, m] = Object.entries(b.modes)[0] ?? []
    return id ? `${AGENT_BY_ID[id as AgentId].label}: ${m === "autopilot" ? "autopilot on" : m === "off" ? "switched off" : "proposes changes for review"}` : null
  })
  const stat = d.agents.find((a) => a.id === open)
  return (
    <Section icon={<Bot />} title="Agents" description="Each agent fixes one kind of problem. Off, Propose (you approve each change), or Autopilot (earned by a record of approved, well-performing changes).">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {d.agents.map((a) => (
          <AgentCard key={a.id} a={a} saving={save.isPending} onMode={(m) => save.mutate({ modes: { [a.id]: m } })} onOpen={() => setOpen(a.id)} onReview={() => onNavigate("inbox", { status: "PENDING", agent: a.id })} />
        ))}
        <div className="flex flex-col justify-between border border-dashed border-rule-2 bg-paper-2/50 p-5">
          <div>
            <p className="flex items-center gap-2 font-display text-[19px] font-bold">
              <ShieldCheck className="h-5 w-5" aria-hidden /> Every agent, every change
            </p>
            <ul className="mt-2 space-y-1 text-[14.5px] leading-relaxed text-muted-foreground">
              <li>· Writes only its own fields: never dates, fees, vacancies or links</li>
              <li>· Every number and name must already be on the page</li>
              <li>· Google spam & AdSense policy checks, no templated copy</li>
              <li>· Score must go up; a second AI reviews the draft</li>
              <li>· Revert any change in one click</li>
            </ul>
          </div>
          <Button variant="link" className="mt-3 self-start" onClick={() => onNavigate("controls")}>
            <Settings2 className="mr-1 h-3.5 w-3.5" /> Tune the rules
          </Button>
        </div>
      </div>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent side="right" className={cn(AP_PORTAL, "w-full overflow-y-auto sm:max-w-lg")}>
          {open && stat && <AgentDrawer a={stat} onRun={(m) => onRun(m, [open])} onNavigate={onNavigate} />}
        </SheetContent>
      </Sheet>
    </Section>
  )
}

function AgentCard({ a, onMode, onOpen, onReview, saving }: { a: AgentStat; onMode: (m: AgentMode) => void; onOpen: () => void; onReview: () => void; saving: boolean }) {
  const def = AGENT_BY_ID[a.id]
  const total = a.outcomes.improved + a.outcomes.neutral + a.outcomes.regressed
  return (
    <article className={cn("relative flex flex-col overflow-hidden border bg-background", a.mode === "off" ? "border-rule" : "border-rule-2", a.mode === "autopilot" && "border-foreground")}>
      <div aria-hidden className={cn("absolute inset-x-0 top-0 h-1", a.mode === "autopilot" ? "bg-brick" : a.mode === "propose" ? "bg-foreground" : "bg-rule")} />
      <header className="flex items-start justify-between gap-3 px-5 pt-5">
        <button type="button" onClick={onOpen} className="group flex min-w-0 items-start gap-3 text-left">
          <span className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center", a.mode === "off" ? "border border-rule text-muted-foreground" : "bg-foreground text-background")}>
            <AgentIcon id={a.id} className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-[20px] font-bold leading-tight group-hover:text-brick">{def.label}</span>
            <span className="mt-1 block text-[13.5px] font-semibold text-muted-foreground">{def.usesLlm ? "Gemini" : "No AI cost"} · {def.promptVersion}</span>
          </span>
        </button>
        {def.autopilotAllowed ? <EligibilityRing e={a.eligibility} /> : <Tag title="Body edits always wait for a human">Human only</Tag>}
      </header>
      <p className="mt-3 line-clamp-2 px-5 text-[14.5px] leading-relaxed text-muted-foreground">{def.description}</p>
      <div className="mt-4 px-5">
        <ModeSwitch label={`${def.label} mode`} value={a.mode} onChange={onMode} disabled={saving} autopilotLocked={!a.eligibility.eligible} autopilotForbidden={!def.autopilotAllowed} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-px border-y border-rule bg-rule">
        {[
          ["Queued", n(a.queued)],
          ["To review", n(a.pending)],
          ["Live (30d)", n(a.applied30d)],
        ].map(([k, v]) => (
          <div key={k} className="bg-background px-3 py-2.5">
            <dt className="text-[13px] font-semibold text-muted-foreground">{k}</dt>
            <dd className="mt-0.5 font-display text-[22px] font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-end justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <Sparkline values={a.series.map((s) => s.applied)} labels={a.series.map((s) => s.day)} label={`${def.label}: changes applied per day`} width={110} height={26} />
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">
            {total ? `${a.outcomes.improved} improved · ${a.outcomes.regressed} lost` : "No outcomes yet"} · {inrSmall(a.costInr30d)}
          </p>
        </div>
        <Button size="sm" variant={a.pending ? "secondary" : "ghost"} className="shrink-0" onClick={onReview} disabled={!a.pending}>
          Review {a.pending ? n(a.pending) : ""} <ArrowRight className="ml-1 h-3.5 w-3.5" />
        </Button>
      </div>
    </article>
  )
}

function AgentDrawer({ a, onRun, onNavigate }: { a: AgentStat; onRun: (m: RunMode) => void; onNavigate: (v: ApView, f?: Record<string, string>) => void }) {
  const def = AGENT_BY_ID[a.id]
  const e = a.eligibility
  return (
    <div className="space-y-6">
      <div>
        <AgentBadge id={a.id} />
        <SheetTitle className="font-bold tracking-[-0.01em] mt-3 text-[26px]">{def.label}</SheetTitle>
        <SheetDescription className="mt-1 text-[15px] leading-relaxed">{def.description}</SheetDescription>
      </div>
      <div>
        <SubHead>Writes</SubHead>
        <div className="flex flex-wrap gap-1.5">
          {def.writes.map((w) => (
            <Tag key={w}>{w}</Tag>
          ))}
        </div>
      </div>
      {def.fixes.length > 0 && (
        <div>
          <SubHead>Fixes these issues</SubHead>
          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {def.fixes.map((f) => (
              <li key={f} className="text-[14.5px]">
                · {issueLabel(f)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <SubHead aside={def.autopilotAllowed ? (e.eligible ? "earned" : `${Math.round(e.progress * 100)}%`) : "never"}>Autopilot record</SubHead>
        <dl className="grid grid-cols-2 gap-y-1.5 text-[14px]">
          <dt className="text-muted-foreground">Reviewed</dt>
          <dd className="text-right tabular-nums">{e.decided}</dd>
          <dt className="text-muted-foreground">Approved</dt>
          <dd className="text-right tabular-nums">{pct(e.approvalRate)}</dd>
          <dt className="text-muted-foreground">Reverted by a person (recent)</dt>
          <dd className={cn("text-right tabular-nums", e.humanReverts && "text-ap-bad")}>{e.humanReverts}</dd>
          <dt className="text-muted-foreground">Measured: improved / lost</dt>
          <dd className="text-right tabular-nums">
            {e.improved} / {e.regressed}
          </dd>
        </dl>
        {!e.eligible && e.missing.length > 0 && (
          <Notice icon={<TriangleAlert className="h-4 w-4" />}>
            <p className="font-semibold">Still needed</p>
            <ul className="mt-0.5 list-disc pl-4 text-[14.5px]">
              {e.missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </Notice>
        )}
      </div>
      <div>
        <SubHead>Outcomes (30 days)</SubHead>
        <StackBar
          parts={[
            { key: "improved", label: "Improved", value: a.outcomes.improved, color: "var(--ap-good)" },
            { key: "neutral", label: "No change", value: a.outcomes.neutral, color: "var(--color-rule-2)" },
            { key: "regressed", label: "Lost traffic", value: a.outcomes.regressed, color: "var(--ap-bad)" },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-2 border-t border-rule pt-5">
        <Button size="sm" onClick={() => onRun("inline")} disabled={a.mode === "off"}>
          <Play className="mr-1.5 h-4 w-4" /> Run this agent (5 pages)
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onRun("dry")}>
          <FlaskConical className="mr-1.5 h-4 w-4" /> Dry run
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onNavigate("inbox", { status: "PENDING", agent: a.id })}>
          Its proposals <ArrowRight className="ml-1 h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}

// ── Activity ──────────────────────────────────────────────────────────────────

function Activity({ d, onNavigate }: { d: Loaded; onNavigate: (v: ApView, f?: Record<string, string>) => void }) {
  return (
    <Section
      icon={<ActivityIcon />}
      title="Activity"
      description="The latest drafts, approvals, autopilot changes and reverts."
      actions={
        <span className="hidden items-center gap-1 text-[12.5px] text-muted-foreground sm:inline-flex">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd> to jump anywhere
        </span>
      }
      flush
    >
      {d.activity.length ? (
        <ol className="divide-y divide-rule border-t border-rule">
          {d.activity.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onNavigate(r.status === "PENDING" || r.status === "BLOCKED" ? "inbox" : "history", { status: r.status, open: r.id })}
                className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-paper-2/70 sm:px-6"
              >
                <AgentBadge id={r.agent} compact />
                <span className="min-w-0">
                  <span className="block truncate text-[15.5px] font-semibold text-foreground">{r.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-muted-foreground">
                    <span className="truncate">{r.path}</span>
                    <DeltaChip before={r.seoBefore} after={r.seoAfter} label="SEO" />
                    <DeltaChip before={r.aiBefore} after={r.aiAfter} label="AI" />
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1.5">
                  <StatusPill status={r.status} auto={r.autoApplied} />
                  <span className="text-[12px] text-muted-foreground">{r.outcomeLabel ? <OutcomeBadge label={r.outcomeLabel} /> : ago(r.updatedAt)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="px-5 pb-5 sm:px-6">
          <Empty title="Nothing yet">Switch the autopilot on, or start a quick run to see the first drafts.</Empty>
        </div>
      )}
    </Section>
  )
}

