"use client"

import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { CircleCheck, Loader2, Rocket } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { AGENT_BY_ID } from "@/lib/seo-agent/registry"
import type { AgentId, CheckResult } from "@/lib/seo-agent/types"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { n } from "../shared"
import { AP_BASE, AP_KEY, inrSmall, useAp } from "./data"
import { AP_PORTAL, AgentBadge, Button, CheckMark, ErrorNote, NUM, Notice, TD, TH } from "./ui"

/** Starting runs: cost estimate → background dispatch, or a small run / dry run inside the request. */

export type RunMode = "estimate" | "inline" | "dry"

interface Estimate {
  agents: { id: AgentId; queued: number; nextRun: number; perPageInr: number; nextRunInr: number; queueInr: number; fromHistory: boolean }[]
  nextRunInr: number
  queueInr: number
  monthlyAtCapInr: number
}

interface Preview {
  agent: AgentId
  path: string
  title: string
  passed: boolean
  checks: CheckResult[]
  seo: [number, number]
  ai: [number, number]
  draft: string
  skip?: string
  error?: string
}

interface RunSummary {
  ok: boolean
  skipped?: string
  triaged: number
  claimed: number
  proposed: number
  blocked: number
  applied: number
  failed: number
  costInr: number
  budgetStop: string | null
  previews?: Preview[]
}

export function useRunController() {
  const [req, setReq] = useState<{ mode: RunMode; agents?: AgentId[]; key: number } | null>(null)
  const start = (mode: RunMode, agents?: AgentId[]) => setReq({ mode, agents, key: Date.now() })
  const close = () => setReq(null)
  const element = req ? req.mode === "estimate" ? <EstimateDialog key={req.key} onClose={close} /> : <InlineRunDialog key={req.key} dry={req.mode === "dry"} agents={req.agents} onClose={close} /> : null
  return { start, element }
}

export function EstimateDialog({ onClose }: { onClose: () => void }) {
  const q = useQuery({ queryKey: [...AP_KEY, "estimate"], queryFn: () => fetcher<{ success: true } & Estimate>(`${AP_BASE}/estimate`) })
  const [shards, setShards] = useState("1")
  const [max, setMax] = useState("")
  const run = useAp<{ action: "dispatch"; dryRun: boolean; shards?: number; maxTasks?: number }>("post", `${AP_BASE}/run`, "Run started on GitHub. Follow it under Runs.")
  const e = q.data
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(AP_PORTAL, "max-w-2xl p-6")}>
        <DialogTitle className="font-bold tracking-[-0.01em] flex items-center gap-2 text-[22px]">
          <Rocket className="h-5 w-5" /> Run in the background
        </DialogTitle>
        <DialogDescription className="text-[15px]">The run happens on GitHub against the database, inside the budget and caps you set. Here is what it should cost.</DialogDescription>
        {q.isLoading && <Skeleton className="h-40" />}
        {q.error && <ErrorNote error={q.error} />}
        {e && (
          <>
            <div className="overflow-x-auto border border-rule">
              <table className="w-full text-[14.5px]">
                <thead>
                  <tr>
                    <th className={TH}>Agent</th>
                    <th className={cn(TH, "text-right")}>Queued</th>
                    <th className={cn(TH, "text-right")}>Next run</th>
                    <th className={cn(TH, "text-right")}>Per page</th>
                    <th className={cn(TH, "text-right")}>Next run cost</th>
                  </tr>
                </thead>
                <tbody>
                  {e.agents.map((a) => (
                    <tr key={a.id}>
                      <td className={TD}>
                        <AgentBadge id={a.id} />
                      </td>
                      <td className={cn(TD, NUM)}>{n(a.queued)}</td>
                      <td className={cn(TD, NUM)}>{n(a.nextRun)}</td>
                      <td className={cn(TD, NUM)} title={a.fromHistory ? "From this agent's own history" : "Default until the agent has history"}>
                        {inrSmall(a.perPageInr)}
                        {!a.fromHistory && <span className="text-muted-foreground">*</span>}
                      </td>
                      <td className={cn(TD, NUM, "font-semibold")}>{inrSmall(a.nextRunInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-3 gap-px border border-rule bg-rule">
              {[
                ["Next run", inrSmall(e.nextRunInr)],
                ["Whole queue", inrSmall(e.queueInr)],
                ["Month at full cap", inrSmall(e.monthlyAtCapInr)],
              ].map(([k, v]) => (
                <div key={k} className="bg-background px-3 py-2">
                  <p className="text-[12.5px] text-muted-foreground">{k}</p>
                  <p className="text-[18px] font-semibold tabular-nums">{v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <label className="text-[13.5px] text-muted-foreground">
                Parallel shards
                <Input type="number" min={1} max={16} value={shards} onChange={(x) => setShards(x.target.value)} className="mt-1 h-9 w-24" />
              </label>
              <label className="text-[13.5px] text-muted-foreground">
                Pages per shard (empty = cap)
                <Input type="number" min={1} max={2000} value={max} onChange={(x) => setMax(x.target.value)} className="mt-1 h-9 w-40" placeholder="per-run cap" />
              </label>
              <p className="pb-2 text-[13.5px] text-muted-foreground">* estimated until the agent has history. Batch mode halves meta / answer cost.</p>
            </div>
          </>
        )}
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" disabled={run.isPending} onClick={() => run.mutate({ action: "dispatch", dryRun: true, shards: Number(shards) || 1, maxTasks: Number(max) || undefined }, { onSuccess: onClose })}>
            Dry run on GitHub
          </Button>
          <Button disabled={run.isPending || !e} onClick={() => run.mutate({ action: "dispatch", dryRun: false, shards: Number(shards) || 1, maxTasks: Number(max) || undefined }, { onSuccess: onClose })}>
            {run.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Rocket className="mr-1.5 h-4 w-4" />} Start run
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function InlineRunDialog({ dry, agents, onClose }: { dry: boolean; agents?: AgentId[]; onClose: () => void }) {
  const run = useAp<{ action: "inline"; dryRun: boolean; maxTasks: number; agents?: AgentId[] }, { summary: RunSummary }>("post", `${AP_BASE}/run`, (r) =>
    dry ? null : r.summary.skipped ? r.summary.skipped : `${r.summary.proposed} draft(s) ready for review${r.summary.applied ? `, ${r.summary.applied} applied by autopilot` : ""}.`
  )
  // Start once on open (the ref survives React's double-invoked effects in development).
  const started = useRef(false)
  const { mutate } = run
  useEffect(() => {
    if (started.current) return
    started.current = true
    mutate({ action: "inline", dryRun: dry, maxTasks: 5, agents })
  }, [mutate, dry, agents])
  const s = run.data?.summary
  return (
    <Dialog open onOpenChange={(o) => !o && !run.isPending && onClose()}>
      <DialogContent className={cn(AP_PORTAL, "max-h-[88vh] max-w-3xl overflow-y-auto p-6")}>
        <DialogTitle className="font-bold tracking-[-0.01em] text-[22px]">{dry ? "Dry run" : "Quick run"}{agents?.length ? `: ${agents.map((a) => AGENT_BY_ID[a].label).join(", ")}` : ""}</DialogTitle>
        <DialogDescription className="text-[15px]">{dry ? "Drafts and checks up to 5 queued pages. Nothing is saved, nothing changes on the site." : "Works up to 5 queued pages now. Drafts go to your inbox; only agents on autopilot apply."}</DialogDescription>
        {run.isPending && (
          <div className="flex items-center gap-3 border border-rule px-4 py-6">
            <Loader2 className="h-5 w-5 animate-spin" />
            <div>
              <p className="font-semibold">Triaging, drafting and checking…</p>
              <p className="text-[13.5px] text-muted-foreground">Usually under a minute.</p>
            </div>
          </div>
        )}
        {run.error && <ErrorNote error={run.error} />}
        {s && (
          <div className="space-y-4">
            {s.skipped ? (
              <Notice>{s.skipped}</Notice>
            ) : (
              <div className="grid grid-cols-3 gap-px border border-rule bg-rule sm:grid-cols-6">
                {[
                  ["Queued", s.triaged],
                  ["Worked", s.claimed],
                  ["Passed", s.proposed],
                  ["Blocked", s.blocked],
                  ["Applied", s.applied],
                  ["Cost", inrSmall(s.costInr)],
                ].map(([k, v]) => (
                  <div key={k} className="bg-background px-3 py-2">
                    <p className="text-[12.5px] text-muted-foreground">{k}</p>
                    <p className="text-[18px] font-semibold tabular-nums">{v}</p>
                  </div>
                ))}
              </div>
            )}
            {s.budgetStop && <Notice tone="alert">{s.budgetStop}</Notice>}
            {s.previews?.map((p, i) => (
              <article key={i} className="border border-rule">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <AgentBadge id={p.agent} compact />
                    <span className="truncate text-[15px] font-semibold">{p.title}</span>
                  </span>
                  <span className={cn("text-[13px] font-semibold", p.passed ? "text-foreground" : "text-ap-bad")}>
                    {p.passed ? (
                      <span className="inline-flex items-center gap-1">
                        <CircleCheck className="h-3.5 w-3.5" /> Would be proposed
                      </span>
                    ) : p.skip ? (
                      `Skipped: ${p.skip}`
                    ) : p.error ? (
                      `Error: ${p.error}`
                    ) : (
                      "Would be blocked"
                    )}
                  </span>
                </header>
                {p.draft && <pre className="max-h-48 overflow-auto whitespace-pre-wrap px-3 py-2 text-[13.5px] leading-relaxed">{p.draft}</pre>}
                {p.checks.length > 0 && (
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 border-t border-rule px-3 py-2">
                    {p.checks.map((c) => (
                      <li key={c.id} className="flex items-center gap-1.5 text-[13.5px]" title={c.detail}>
                        <CheckMark status={c.status} /> {c.label}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
            {dry && s.previews && !s.previews.length && <Notice>The queue is empty for the active agents. Switch an agent on, or queue pages from the Inventory.</Notice>}
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose} disabled={run.isPending}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
