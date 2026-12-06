"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNow } from "date-fns"
import { Loader2, Save, ShieldCheck, Trash2 } from "lucide-react"
import { api, fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "@/components/admin/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { T_CARD, T_PRIMARY } from "@/components/admin/list/tokens"

interface Counts {
  deleted: number
  kept: number
}

interface Preview {
  at: string
  jobs: Counts
  privateJobs: Counts
  capped: boolean
  samples: { job: string[]; privateJob: string[] }
}

interface RetentionResponse {
  settings: {
    enabled: boolean
    jobGraceDays: number
    privateJobGraceDays: number
    lastRunAt: string | null
    lastResult: Omit<Preview, "samples"> | null
    updatedAt: string | null
  }
  totals: { job: { live: number; expired: number }; privateJob: { live: number; expired: number } }
  preview: Preview
}

const KEY = ["content-retention"]

function Figure({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl border border-rule p-3">
      <p className="text-2xl font-semibold tabular-nums text-foreground">{value.toLocaleString("en-IN")}</p>
      <p className="text-sm font-semibold">{label}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Form({ data }: { data: RetentionResponse }) {
  const qc = useQueryClient()
  const s = data.settings
  const [form, setForm] = useState({ enabled: s.enabled, jobGraceDays: String(s.jobGraceDays), privateJobGraceDays: String(s.privateJobGraceDays) })

  const save = useMutation({
    mutationFn: () =>
      api.patch("/api/admin/retention", {
        enabled: form.enabled,
        jobGraceDays: Number(form.jobGraceDays),
        privateJobGraceDays: Number(form.privateJobGraceDays),
      }),
    onSuccess: () => {
      toast("Cleanup settings saved.", "success")
      qc.invalidateQueries({ queryKey: KEY })
    },
    onError: (e: Error) => toast(e.message, "destructive"),
  })

  return (
    <Card className={cn(T_CARD, "p-5")}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold">Automatic cleanup</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">Runs daily with the expiry job (about 23:55 IST) and deletes postings that expired long ago.</p>
        </div>
        <Switch checked={form.enabled} onCheckedChange={(v) => setForm((f) => ({ ...f, enabled: v }))} aria-label="Automatic cleanup" />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted-foreground">Delete government jobs expired for (days)</span>
          <Input type="number" min={7} max={365} value={form.jobGraceDays} onChange={(e) => setForm((f) => ({ ...f, jobGraceDays: e.target.value }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted-foreground">Delete private jobs closed for (days)</span>
          <Input type="number" min={7} max={365} value={form.privateJobGraceDays} onChange={(e) => setForm((f) => ({ ...f, privateJobGraceDays: e.target.value }))} />
        </label>
      </div>
      <div className="mt-4 flex justify-end">
        <Button className={T_PRIMARY} onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
          Save
        </Button>
      </div>
    </Card>
  )
}

export function CleanupPanel() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: KEY, queryFn: () => fetcher<RetentionResponse>("/api/admin/retention") })

  const run = useMutation({
    mutationFn: () => api.post<{ result: Preview }>("/api/admin/retention", {}),
    onSuccess: ({ result: r }) => {
      toast(`Deleted ${r.jobs.deleted} government and ${r.privateJobs.deleted} private jobs${r.capped ? " (more left for the next run)" : ""}.`, "success")
      qc.invalidateQueries({ queryKey: KEY })
      qc.invalidateQueries({ queryKey: ["job-feeds"] })
    },
    onError: (e: Error) => toast(e.message, "destructive"),
  })

  if (q.isError) return <p className="rounded-2xl border border-rule p-6 text-sm text-red-600">{(q.error as Error).message}</p>
  if (!q.data) return <Skeleton className="h-96" />
  const { settings, totals, preview } = q.data
  const due = preview.jobs.deleted + preview.privateJobs.deleted
  const last = settings.lastResult

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <Form key={settings.updatedAt ?? "new"} data={q.data} />

        <Card className={cn(T_CARD, "p-5")}>
          <h3 className="text-base font-semibold">Next cleanup</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">What the next run would delete with the saved settings.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Figure label="Government jobs" value={preview.jobs.deleted} hint={`${preview.jobs.kept} expired kept (still linked or in use)`} />
            <Figure label="Private jobs" value={preview.privateJobs.deleted} hint={`${preview.privateJobs.kept} closed kept (still in use)`} />
          </div>
          {(preview.samples.job.length > 0 || preview.samples.privateJob.length > 0) && (
            <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
              {[...preview.samples.job, ...preview.samples.privateJob].slice(0, 8).map((t, i) => (
                <li key={i} className="truncate">• {t}</li>
              ))}
            </ul>
          )}
          {preview.capped && <p className="mt-3 text-xs text-muted-foreground">More are eligible: each run deletes a limited batch.</p>}
          <div className="mt-4 flex justify-end">
            <Button
              variant="destructive"
              disabled={run.isPending || due === 0}
              onClick={() => {
                if (window.confirm(`Permanently delete ${due} expired postings now? This cannot be undone.`)) run.mutate()
              }}
            >
              {run.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />}
              Delete now
            </Button>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className={cn(T_CARD, "p-5")}>
          <h3 className="text-sm font-semibold">Stored postings</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Figure label="Gov live" value={totals.job.live} />
            <Figure label="Gov expired" value={totals.job.expired} />
            <Figure label="Private live" value={totals.privateJob.live} />
            <Figure label="Private closed" value={totals.privateJob.expired} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {settings.lastRunAt && last
              ? `Last cleanup ${formatDistanceToNow(new Date(settings.lastRunAt), { addSuffix: true })}: ${last.jobs.deleted} government, ${last.privateJobs.deleted} private deleted.`
              : "No cleanup has run yet."}
          </p>
        </Card>

        <Card className={cn(T_CARD, "p-5")}>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4" /> Always kept
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
            <li>• Live, upcoming and recently expired postings</li>
            <li>• Government jobs linked to a result, admit card, answer key or syllabus</li>
            <li>• Postings in a user&apos;s application tracker or with comments</li>
            <li>• Private jobs with coin or reward records, or still listed by their source</li>
            <li>• Postings linked from an active featured slide</li>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">Bookmarks and view counters of deleted postings are removed with them.</p>
        </Card>
      </div>
    </div>
  )
}
