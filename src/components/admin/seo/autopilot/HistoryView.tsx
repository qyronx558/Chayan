"use client"

import { useEffect, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Loader2, Search } from "lucide-react"
import { api, fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { AGENTS } from "@/lib/seo-agent/registry"
import type { AgentId } from "@/lib/seo-agent/types"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { toast } from "@/components/ui/toast"
import { ago, n, SEO_KEY, typeLabel } from "../shared"
import { AP_BASE, AP_KEY, DEFAULT_INBOX, useProposals, type InboxFilters } from "./data"
import { ProposalDetail, RevertButton } from "./ProposalDetail"
import { CARD, AP_PORTAL, AgentBadge, DeltaChip, Empty, ErrorNote, FacetChip, NUM, OutcomeBadge, PathLink, Section, Segmented, StatusPill, TD, TH, selectCls } from "./ui"

/** What went live, what it did, and one-click revert. Plus the impact report by agent and content type. */

interface ImpactRow {
  key: string
  applied: number
  improved: number
  neutral: number
  regressed: number
  measuring: number
  reverted: number
  seo: number | null
  ai: number | null
  clicks0: number
  clicks1: number
}

export function HistoryView({ initial, openId, onOpen }: { initial?: Partial<InboxFilters>; openId: string | null; onOpen: (id: string | null) => void }) {
  const [tab, setTab] = useState<"changes" | "impact">("changes")
  return (
    <div className="space-y-4">
      <Segmented
        label="History view"
        value={tab}
        onChange={setTab}
        options={[
          { value: "changes", label: "Changes" },
          { value: "impact", label: "Impact report" },
        ]}
      />
      {tab === "changes" ? <Changes initial={initial} openId={openId} onOpen={onOpen} /> : <Impact />}
    </div>
  )
}

function Changes({ initial, openId, onOpen }: { initial?: Partial<InboxFilters>; openId: string | null; onOpen: (id: string | null) => void }) {
  const [f, setF] = useState<InboxFilters>({ ...DEFAULT_INBOX, status: "APPLIED,REVERTED", sort: "applied", ...initial, ...(initial?.status && !["APPLIED", "REVERTED", "APPLIED,REVERTED"].includes(initial.status) ? { status: "APPLIED,REVERTED" } : {}) })
  const [qText, setQText] = useState("")
  useEffect(() => {
    const t = setTimeout(() => setF((x) => ({ ...x, q: qText })), 300)
    return () => clearTimeout(t)
  }, [qText])
  const list = useProposals(f)
  const qc = useQueryClient()
  const revert = async (id: string) => {
    try {
      await api.post(`${AP_BASE}/proposals/${id}/revert`, {})
      toast("Reverted: the page is back to how it was", "success")
    } catch (e) {
      toast((e as Error).message, "destructive")
    }
    qc.invalidateQueries({ queryKey: SEO_KEY })
  }
  const items = list.data?.items ?? []
  const set = (p: Partial<InboxFilters>) => setF((x) => ({ ...x, ...p }))

  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center gap-2 border-b border-rule px-3 py-2.5">
        <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Search page" className="h-8 pl-8 text-[14.5px]" />
        </div>
        <FacetChip active={!f.auto} onClick={() => set({ auto: "" })}>
          Everyone
        </FacetChip>
        <FacetChip active={f.auto === "true"} onClick={() => set({ auto: "true" })}>
          Autopilot
        </FacetChip>
        <FacetChip active={f.auto === "false"} onClick={() => set({ auto: "false" })}>
          Approved by a person
        </FacetChip>
        <select aria-label="Outcome" className={cn(selectCls, "h-8")} value={f.outcome ?? ""} onChange={(e) => set({ outcome: e.target.value })}>
          <option value="">Any outcome</option>
          <option value="measuring">Still measuring</option>
          <option value="improved">Improved</option>
          <option value="neutral">No change</option>
          <option value="regressed">Lost traffic</option>
        </select>
        <select aria-label="Agent" className={cn(selectCls, "h-8")} value={f.agent[0] ?? ""} onChange={(e) => set({ agent: e.target.value ? [e.target.value] : [] })}>
          <option value="">All agents</option>
          {AGENTS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
        {list.isFetching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>
      {list.isLoading ? (
        <div className="space-y-px p-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : list.error ? (
        <div className="p-4">
          <ErrorNote error={list.error} />
        </div>
      ) : !items.length ? (
        <div className="p-4">
          <Empty title="No changes yet">Approved and autopilot changes appear here, with what each one did to traffic.</Empty>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-[14.5px]">
            <thead>
              <tr>
                <th className={TH}>Page</th>
                <th className={TH}>Agent</th>
                <th className={TH}>Score</th>
                <th className={TH}>Status</th>
                <th className={TH}>Outcome</th>
                <th className={cn(TH, "text-right")}>Live</th>
                <th className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="cursor-pointer transition-colors hover:bg-paper-2/50" onClick={() => onOpen(p.id)}>
                  <td className={cn(TD, "max-w-[300px]")}>
                    <p className="truncate font-semibold">{p.title}</p>
                    <span onClick={(e) => e.stopPropagation()}>
                      <PathLink path={p.path} className="text-[12.5px] text-muted-foreground" />
                    </span>
                  </td>
                  <td className={TD}>
                    <AgentBadge id={p.agent} />
                  </td>
                  <td className={TD}>
                    <div className="flex flex-col gap-0.5">
                      <DeltaChip label="SEO" before={p.seoBefore} after={p.seoAfter} />
                      <DeltaChip label="AI" before={p.aiBefore} after={p.aiAfter} />
                    </div>
                  </td>
                  <td className={TD}>
                    <StatusPill status={p.status} auto={p.autoApplied} />
                  </td>
                  <td className={TD}>{p.status === "APPLIED" ? <OutcomeBadge label={p.outcomeLabel} measuring="Measuring…" /> : <span className="text-[12.5px] text-muted-foreground">-</span>}</td>
                  <td className={cn(TD, NUM, "text-muted-foreground")}>{ago(p.appliedAt)}</td>
                  <td className={cn(TD, "text-right")} onClick={(e) => e.stopPropagation()}>
                    {p.status === "APPLIED" && <RevertButton id={p.id} onRevert={revert} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={!!openId} onOpenChange={(o) => !o && onOpen(null)}>
        <SheetContent side="right" className={cn(AP_PORTAL, "w-full p-0 sm:max-w-2xl")}>
          <SheetTitle className="font-bold tracking-[-0.01em] sr-only">Change details</SheetTitle>
          {openId && <DetailWrap id={openId} onRevert={revert} />}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function DetailWrap({ id, onRevert }: { id: string; onRevert: (id: string) => void }) {
  const [reject, setReject] = useState(false)
  const [edit, setEdit] = useState(false)
  return <ProposalDetail id={id} handlers={{ onApprove: () => {}, onReject: () => {}, onRevert }} rejectOpen={reject} setRejectOpen={setReject} editing={edit} setEditing={setEdit} />
}

// ── Impact report ─────────────────────────────────────────────────────────────

const INK = { improved: "var(--ap-good)", neutral: "var(--color-rule-2)", regressed: "var(--ap-bad)" }

function Impact() {
  const q = useQuery({ queryKey: [...AP_KEY, "impact"], queryFn: () => fetcher<{ byAgent: ImpactRow[]; byType: ImpactRow[]; timeline: { week: string; applied: number; improved: number; regressed: number }[] }>(`${AP_BASE}/outcomes`) })
  if (q.isLoading) return <Skeleton className="h-80" />
  if (q.error) return <ErrorNote error={q.error} />
  const d = q.data
  if (!d || (!d.byAgent.length && !d.timeline.length)) return <Empty title="No impact yet">Once changes go live and their measuring window ends, this report shows what each agent achieved.</Empty>
  const weeks = d.timeline.map((w) => ({ week: w.week, Improved: w.improved, "Other / measuring": Math.max(0, w.applied - w.improved - w.regressed), "Lost traffic": w.regressed }))
  return (
    <div className="space-y-6">
      <Section title="Changes per week" description="Bars show changes that went live each week, split by what happened to their traffic afterwards.">
        <figure>
          <figcaption className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
            {(
              [
                ["Improved", INK.improved],
                ["Other / measuring", INK.neutral],
                ["Lost traffic", INK.regressed],
              ] as const
            ).map(([k, c]) => (
              <span key={k} className="flex items-center gap-1.5 text-[13.5px]">
                <span aria-hidden className="h-2.5 w-2.5" style={{ background: c }} />
                {k}
              </span>
            ))}
          </figcaption>
          <div className="h-[240px] w-full text-muted-foreground">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeks} margin={{ top: 6, right: 8, bottom: 0, left: -8 }} barCategoryGap="22%">
                <CartesianGrid stroke="currentColor" strokeOpacity={0.14} vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: "currentColor", fontFamily: "var(--font-outlier)" }} tickLine={false} axisLine={{ stroke: "var(--color-rule)" }} tickFormatter={(w: string) => new Date(w).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} minTickGap={20} />
                <YAxis tick={{ fontSize: 11, fill: "currentColor", fontFamily: "var(--font-outlier)" }} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
                <Tooltip
                  cursor={{ fill: "var(--color-paper-2)", opacity: 0.6 }}
                  content={({ active, payload, label }) =>
                    active && payload?.length ? (
                      <div className="min-w-[11rem] border border-rule-2 bg-background px-3 py-2">
                        <p className="mb-1 border-b border-rule pb-1 text-[13px] font-semibold">Week of {new Date(String(label)).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
                        {payload.map((p) => (
                          <p key={String(p.dataKey)} className="flex justify-between gap-4 py-0.5 text-[13.5px]">
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <span aria-hidden className="h-2 w-2" style={{ background: p.color }} />
                              {p.name}
                            </span>
                            <span className="font-semibold tabular-nums text-foreground">{n(Number(p.value))}</span>
                          </p>
                        ))}
                      </div>
                    ) : null
                  }
                />
                <Bar dataKey="Improved" stackId="a" fill={INK.improved} stroke="var(--background)" strokeWidth={2} isAnimationActive={false} />
                <Bar dataKey="Other / measuring" stackId="a" fill={INK.neutral} stroke="var(--background)" strokeWidth={2} isAnimationActive={false} />
                <Bar dataKey="Lost traffic" stackId="a" fill={INK.regressed} stroke="var(--background)" strokeWidth={2} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </Section>
      <div className="grid gap-6 xl:grid-cols-2">
        <ImpactTable title="By agent" rows={d.byAgent} label={(k) => <AgentBadge id={k as AgentId} />} sortKey={(k) => AGENTS.findIndex((a) => a.id === k)} />
        <ImpactTable title="By content type" rows={d.byType} label={(k) => <span className="font-semibold">{typeLabel(k)}</span>} />
      </div>
      <p className="text-[12.5px] text-muted-foreground">Lift = average score gain at apply time. Clicks compare the measuring window with the same window before the change (Search Console).</p>
    </div>
  )
}

function ImpactTable({ title, rows, label, sortKey }: { title: string; rows: ImpactRow[]; label: (k: string) => React.ReactNode; sortKey?: (k: string) => number }) {
  const sorted = [...rows].sort((a, b) => (sortKey ? sortKey(a.key) - sortKey(b.key) : b.applied - a.applied))
  return (
    <Section title={title} flush>
      <div className="overflow-x-auto border-t border-rule">
        <table className="w-full text-[14.5px]">
          <thead>
            <tr>
              <th className={TH}>{title.replace("By ", "")}</th>
              <th className={cn(TH, "text-right")}>Live</th>
              <th className={TH}>Outcomes</th>
              <th className={cn(TH, "text-right")}>Lift</th>
              <th className={cn(TH, "text-right")}>Clicks</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const measured = r.improved + r.neutral + r.regressed
              const clickD = r.clicks0 ? (r.clicks1 - r.clicks0) / r.clicks0 : null
              return (
                <tr key={r.key}>
                  <td className={TD}>{label(r.key)}</td>
                  <td className={cn(TD, NUM)}>{n(r.applied)}</td>
                  <td className={cn(TD, "w-44")}>
                    {measured ? (
                      <div title={`${r.improved} improved · ${r.neutral} no change · ${r.regressed} lost`}>
                        <div className="flex h-2 gap-[2px]">
                          {(["improved", "neutral", "regressed"] as const).map((k) => (r[k] ? <span key={k} style={{ flex: r[k], background: INK[k] }} /> : null))}
                        </div>
                        <p className="mt-1 text-[12px] text-muted-foreground">
                          {r.improved}↑ · {r.neutral}= · {r.regressed}↓{r.measuring ? ` · ${r.measuring} measuring` : ""}
                        </p>
                      </div>
                    ) : (
                      <span className="text-[12.5px] text-muted-foreground">{r.measuring} measuring</span>
                    )}
                  </td>
                  <td className={cn(TD, NUM)}>
                    +{(r.seo ?? 0).toFixed(1)} <span className="text-muted-foreground">/ AI +{(r.ai ?? 0).toFixed(1)}</span>
                  </td>
                  <td className={cn(TD, NUM, clickD !== null && clickD < 0 && "text-ap-bad")}>{clickD === null ? "-" : `${clickD >= 0 ? "+" : ""}${Math.round(clickD * 100)}%`}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

