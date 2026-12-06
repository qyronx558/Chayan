"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { CircleStop, ExternalLink, ScrollText, Terminal } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { ago, n } from "../shared"
import { AP_BASE, AP_KEY, inrSmall, useAp, type RunRow } from "./data"
import { CARD, Pill, AP_PORTAL, Button, Empty, ErrorNote, LiveDot, NUM, Section, TD, TH } from "./ui"

/** Run history (database) and live GitHub runs (GitHub API, so watching never wakes the database). */

interface GhRun {
  id: number
  status: string
  conclusion: string | null
  event: string
  createdAt: string
  updatedAt: string
  url: string
  title: string
}

interface RunsResponse {
  configured: boolean
  runs: RunRow[]
  github: GhRun[]
  scheduled: GhRun[]
  githubError: string | null
}

const visible = () => typeof document === "undefined" || document.visibilityState === "visible"
const isLive = (r: GhRun) => r.status === "queued" || r.status === "in_progress" || r.status === "waiting" || r.status === "pending"

export function RunsView() {
  const [open, setOpen] = useState<RunRow | null>(null)
  const q = useQuery({
    queryKey: [...AP_KEY, "runs"],
    queryFn: () => fetcher<RunsResponse>(`${AP_BASE}/runs`),
    // Fast refresh only while a GitHub run is live, and never while the tab is hidden.
    refetchInterval: (query) => (!visible() ? false : (query.state.data?.github ?? []).some(isLive) ? 10_000 : 60_000),
  })
  const cancel = useAp<{ action: "cancel"; runId: number }>("post", `${AP_BASE}/run`, "Cancel requested")
  if (q.isLoading) return <Skeleton className="h-96" />
  if (q.error) return <ErrorNote error={q.error} />
  const d = q.data
  if (!d) return null
  const live = d.github.filter(isLive)

  return (
    <div className="space-y-6">
      {live.length > 0 && (
        <section className={CARD}>
          {live.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 border-b border-rule px-4 py-3 last:border-0">
              <LiveDot />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Run in progress on GitHub</p>
                <p className="text-[13px] text-muted-foreground">
                  {r.status.replace("_", " ")} · started {ago(r.createdAt)} · {r.title}
                </p>
              </div>
              <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13.5px] hover:text-brick">
                <ScrollText className="h-3.5 w-3.5" /> Logs
              </a>
              <Button size="sm" variant="outline" className="" disabled={cancel.isPending} onClick={() => cancel.mutate({ action: "cancel", runId: r.id })}>
                <CircleStop className="mr-1.5 h-4 w-4" /> Cancel
              </Button>
            </div>
          ))}
        </section>
      )}

      <Section title="Run history" description="Every autopilot run, scheduled or started here. Open one to see its step-by-step log." flush>
        {d.runs.length ? (
          <div className="overflow-x-auto border-t border-rule">
            <table className="w-full min-w-[820px] text-[14.5px]">
              <thead>
                <tr>
                  <th className={TH}>Started</th>
                  <th className={TH}>Trigger</th>
                  <th className={TH}>Status</th>
                  <th className={cn(TH, "text-right")}>Worked</th>
                  <th className={cn(TH, "text-right")}>Passed</th>
                  <th className={cn(TH, "text-right")}>Blocked</th>
                  <th className={cn(TH, "text-right")}>Applied</th>
                  <th className={cn(TH, "text-right")}>Tokens</th>
                  <th className={cn(TH, "text-right")}>Cost</th>
                  <th className={cn(TH, "text-right")}>Took</th>
                </tr>
              </thead>
              <tbody>
                {d.runs.map((r) => (
                  <tr key={r.id} className="cursor-pointer transition-colors hover:bg-paper-2/50" onClick={() => setOpen(r)}>
                    <td className={cn(TD, "text-[13.5px]")}>
                      {new Date(r.startedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      <span className="block text-[12px] text-muted-foreground">{ago(r.startedAt)}</span>
                    </td>
                    <td className={cn(TD, "text-[13.5px]")}>
                      {r.trigger}
                      {r.shard && <span className="text-muted-foreground"> · shard {r.shard}</span>}
                    </td>
                    <td className={TD}>
                      <RunStatus status={r.status} />
                    </td>
                    <td className={cn(TD, NUM)}>{n(r.claimed)}</td>
                    <td className={cn(TD, NUM)}>{n(r.proposed)}</td>
                    <td className={cn(TD, NUM, r.blocked > 0 && "text-ap-bad")}>{n(r.blocked)}</td>
                    <td className={cn(TD, NUM, "font-semibold")}>{n(r.applied)}</td>
                    <td className={cn(TD, NUM, "text-muted-foreground")}>{n(r.tokensIn + r.tokensOut)}</td>
                    <td className={cn(TD, NUM)}>{inrSmall(r.costMicros / 1e6)}</td>
                    <td className={cn(TD, NUM, "text-muted-foreground")}>{r.finishedAt ? dur(r.startedAt, r.finishedAt) : "…"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-4 pb-5 sm:px-5">
            <Empty title="No runs yet">Runs happen in the scheduled windows once autopilot is on, or start one with Run now.</Empty>
          </div>
        )}
      </Section>

      {d.configured && (d.github.length > 0 || d.scheduled.length > 0) && (
        <Section title="On GitHub" description="Background runs (this workflow) and the scheduled windows the autopilot rides on." flush>
          <ul className="divide-y divide-rule border-t border-rule">
            {[...d.github.map((r) => ({ ...r, kind: "Autopilot" })), ...d.scheduled.map((r) => ({ ...r, kind: "Scheduled window" }))]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .slice(0, 12)
              .map((r) => (
                <li key={`${r.kind}-${r.id}`} className="flex items-center gap-3 px-4 py-2 sm:px-5">
                  {isLive(r) ? <LiveDot /> : <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0", r.conclusion === "success" ? "bg-ap-good" : r.conclusion ? "bg-ap-bad" : "bg-paper-3 ring-1 ring-rule-2")} />}
                  <span className="min-w-0 flex-1 truncate text-[14.5px]">
                    <span className="text-[12.5px] text-muted-foreground">{r.kind} · </span>
                    {r.title}
                  </span>
                  <span className="text-[13px] text-muted-foreground">{r.conclusion ?? r.status.replace("_", " ")}</span>
                  <span className="w-20 text-right text-[12.5px] text-muted-foreground">{ago(r.createdAt)}</span>
                  <a href={r.url} target="_blank" rel="noreferrer" aria-label="Open on GitHub" className="text-muted-foreground hover:text-foreground">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </li>
              ))}
          </ul>
        </Section>
      )}
      {d.githubError && <p className="text-[13.5px] text-ap-bad">GitHub: {d.githubError}</p>}

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent side="right" className={cn(AP_PORTAL, "w-full overflow-y-auto sm:max-w-xl")}>
          {open && <RunConsole r={open} />}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function RunStatus({ status }: { status: string }) {
  const s = status.toLowerCase()
  const tone = s === "ok" || s === "done" || s === "success" ? "good" : s === "running" ? "info" : s === "failed" || s === "error" ? "bad" : s === "stopped" || s === "budget" ? "warn" : "neutral"
  return <Pill tone={tone}>{s}</Pill>
}

const dur = (a: string, b: string) => {
  const s = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}

function RunConsole({ r }: { r: RunRow }) {
  const steps = r.steps ?? []
  return (
    <div className="space-y-5">
      <div>
        <SheetTitle className="font-bold tracking-[-0.01em] flex items-center gap-2 text-[24px]">
          <Terminal className="h-5 w-5" /> Run log
        </SheetTitle>
        <SheetDescription className="text-[13.5px]">
          {new Date(r.startedAt).toLocaleString("en-IN")} · {r.trigger}
          {r.shard ? ` · shard ${r.shard}` : ""} · {r.finishedAt ? dur(r.startedAt, r.finishedAt) : "running"}
        </SheetDescription>
      </div>
      <div className="grid grid-cols-3 gap-px border border-rule bg-rule">
        {[
          ["Queued", r.triaged],
          ["Worked", r.claimed],
          ["Passed", r.proposed],
          ["Blocked", r.blocked],
          ["Applied", r.applied],
          ["Failed", r.failed],
          ["AI calls", r.llmCalls],
          ["Tokens", r.tokensIn + r.tokensOut],
          ["Cost", inrSmall(r.costMicros / 1e6)],
        ].map(([k, v]) => (
          <div key={String(k)} className="bg-background px-3 py-2">
            <p className="text-[12px] text-muted-foreground">{k}</p>
            <p className="text-[16px] font-semibold tabular-nums">{typeof v === "number" ? n(v) : v}</p>
          </div>
        ))}
      </div>
      {r.error && <p className="bg-ap-bad-soft px-4 py-3 text-[14.5px] font-semibold text-ap-bad">{r.error}</p>}
      <ol className="relative space-y-0 border-l border-rule pl-4">
        {steps.map((s, i) => (
          <li key={i} className="relative pb-3">
            <span aria-hidden className={cn("absolute -left-[22px] top-1 h-3 w-3 border-2 border-background", /fail|error|stop/i.test(s.message) ? "bg-ap-bad" : "bg-ap-good")} />
            <p className="text-[12px] text-muted-foreground">
              {new Date(s.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · {s.step}
            </p>
            <p className="text-[14.5px] leading-snug">{s.message}</p>
          </li>
        ))}
        {!steps.length && <li className="text-[14.5px] text-muted-foreground">No steps recorded.</li>}
      </ol>
    </div>
  )
}
