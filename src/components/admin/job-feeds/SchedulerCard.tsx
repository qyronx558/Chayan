"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNow } from "date-fns"
import { ExternalLink, Loader2, Pause, Play, RefreshCw, Square } from "lucide-react"
import { api, fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/admin/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { T_CARD, T_PRIMARY } from "@/components/admin/list/tokens"
import type { RunsResponse, SettingsResponse } from "./types"

function runBadge(r: { status: string; conclusion: string | null }) {
  if (r.status !== "completed") return { label: r.status === "queued" ? "Queued" : "Running", cls: "bg-paper-2 text-foreground" }
  if (r.conclusion === "success") return { label: "Success", cls: "bg-paper-3 text-foreground" }
  if (r.conclusion === "cancelled") return { label: "Cancelled", cls: "bg-paper-2 text-muted-foreground" }
  return { label: "Failed", cls: "bg-destructive/10 text-brick" }
}

export function SchedulerCard({ settings }: { settings: SettingsResponse | undefined }) {
  const qc = useQueryClient()
  const enabled = settings?.settings.enabled ?? true
  const [allSources, setAllSources] = useState(false)

  const runs = useQuery({
    queryKey: ["job-feeds", "runs"],
    queryFn: () => fetcher<RunsResponse>("/api/admin/private-feeds/runs"),
    refetchInterval: (q) => (q.state.data?.runs?.some((r) => r.status !== "completed") ? 15_000 : false),
  })
  const refreshRuns = () => setTimeout(() => qc.invalidateQueries({ queryKey: ["job-feeds", "runs"] }), 4000)

  const toggle = useMutation({
    mutationFn: () => api.patch("/api/admin/private-feeds/settings", { enabled: !enabled }),
    onSuccess: () => {
      toast(enabled ? "Automatic seeding paused." : "Automatic seeding resumed.", "success")
      qc.invalidateQueries({ queryKey: ["job-feeds"] })
    },
    onError: (e: Error) => toast(e.message, "destructive"),
  })

  const start = useMutation({
    mutationFn: () => api.post("/api/admin/private-feeds/runs", { allSources }),
    onSuccess: () => {
      toast("Sync started. It appears below within a few seconds.", "success")
      refreshRuns()
    },
    onError: (e: Error) => toast(e.message, "destructive"),
  })

  const cancel = useMutation({
    mutationFn: (id: number) => api.post("/api/admin/private-feeds/runs/cancel", { id }),
    onSuccess: () => {
      toast("Cancel requested.", "success")
      refreshRuns()
    },
    onError: (e: Error) => toast(e.message, "destructive"),
  })

  const active = runs.data?.runs.some((r) => r.status !== "completed") ?? false

  return (
    <Card className={cn(T_CARD, "p-5")}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className={cn("mt-1 inline-flex h-3 w-3 shrink-0 rounded-full", enabled ? "bg-foreground" : "bg-brick")} aria-hidden />
          <div>
            <h2 className="text-lg font-semibold text-foreground">{enabled ? "Feed sync is running on schedule" : "Feed sync is paused"}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {enabled
                ? `The scheduler wakes every 6 hours and syncs sources older than ${settings?.settings.intervalHours ?? 6} h.`
                : "Scheduled syncs are skipped. Manual syncs below still run."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant={enabled ? "secondary" : "default"}
          className={enabled ? "" : T_PRIMARY}
          disabled={toggle.isPending || !settings}
          onClick={() => toggle.mutate()}
        >
          {enabled ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
          {enabled ? "Pause sync" : "Resume sync"}
        </Button>
      </div>

      <div className="mt-5 border-t border-rule pt-4">
        {runs.data && !runs.data.configured ? (
          <p className="text-sm text-muted-foreground">
            Add <code className="rounded bg-paper-2 px-1">INGEST_GITHUB_TOKEN</code> to the site&apos;s environment to start, watch and cancel syncs from here.
            Locally: <code className="rounded bg-paper-2 px-1">npm run feeds</code>
          </p>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <Checkbox checked={allSources} onCheckedChange={(v) => setAllSources(v === true)} /> All sources, not only due ones
            </label>
            <div className="flex gap-2 sm:ml-auto">
              <Button type="button" variant="ghost" size="sm" onClick={() => runs.refetch()} disabled={runs.isFetching}>
                <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", runs.isFetching && "animate-spin")} /> Refresh
              </Button>
              <Button type="button" className={T_PRIMARY} disabled={start.isPending || active} onClick={() => start.mutate()} title={active ? "A sync is already running" : undefined}>
                {start.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                Sync now
              </Button>
            </div>
          </div>
        )}

        {runs.data?.error && <p className="mt-2 text-sm text-brick">{runs.data.error}</p>}
        {runs.isLoading ? (
          <Skeleton className="mt-3 h-20" />
        ) : runs.data?.runs.length ? (
          <ul className="mt-3 divide-y divide-rule">
            {runs.data.runs.slice(0, 8).map((r) => {
              const b = runBadge(r)
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <Badge variant="secondary" className={cn("border-0", b.cls)}>{b.label}</Badge>
                  <span className="text-foreground">{r.event === "schedule" ? "Scheduled" : "Manual"}</span>
                  <span className="text-muted-foreground">{formatDistanceToNow(new Date(r.createdAt), { addSuffix: true })}</span>
                  <span className="ml-auto flex items-center gap-3">
                    {r.status !== "completed" && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-brick hover:underline disabled:opacity-50"
                        disabled={cancel.isPending}
                        onClick={() => window.confirm("Cancel this sync? Work already saved stays.") && cancel.mutate(r.id)}
                      >
                        <Square className="h-3.5 w-3.5" /> Cancel
                      </button>
                    )}
                    <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brick hover:underline">
                      Logs <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </span>
                </li>
              )
            })}
          </ul>
        ) : runs.data?.configured ? (
          <p className="mt-3 text-sm text-muted-foreground">No syncs yet.</p>
        ) : null}
      </div>
    </Card>
  )
}
