"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowRight, Loader2, RefreshCw } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "./autopilot/ui"
import { Skeleton } from "@/components/ui/skeleton"
import { ago, BarList, type DeskTab, Empty, ErrorNote, Figure, FigureStrip, n, NUM, PathLink, pct, PositionTrack, Section, SEO_KEY, SubHead, Tag, TD, TH, useSeoAction } from "./shared"
import { TrafficChart } from "./TrafficChart"

interface SearchResponse {
  gscConfigured: boolean
  lastGscAt: string | null
  summary: {
    range: { startDate: string; endDate: string }
    totals: { clicks: number; impressions: number; ctr: number; position: number }
    series: { date: string; clicks: number; impressions: number }[]
    appearance: { type: string; clicks: number; impressions: number }[]
  } | null
  topQueries: { query: string; clicks: number; impressions: number; position: number }[]
  quickWins: { id: string; query: string; page: string; clicks: number; impressions: number; ctr: number; position: number }[]
  cannibalization: { query: string; pages: number; impressions: number; clicks: number; rows: { page: string; impressions: number; clicks: number; position: number }[] }[]
  vitals: { template: string; metric: string; p75: number; samples: number }[]
  coverage: { status: string | null; pages: number }[]
  notIndexed: { entityType: string; entityId: string; path: string; title: string; indexStatus: string | null }[]
}

// Google "good" thresholds (p75).
const GOOD: Record<string, number> = { LCP: 2500, INP: 200, CLS: 0.1, FCP: 1800, TTFB: 800 }
const METRICS: [string, string][] = [
  ["LCP", "Largest paint"],
  ["INP", "Interaction"],
  ["CLS", "Layout shift"],
  ["FCP", "First paint"],
  ["TTFB", "Server response"],
]
const fmtVital = (m: string, v: number) => (m === "CLS" ? v.toFixed(2) : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`)
const fmtRange = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })

export function SearchTab({ onOpen, onNavigate }: { onOpen: (type: string, id: string) => void; onNavigate: (t: DeskTab) => void }) {
  const q = useQuery({ queryKey: [...SEO_KEY, "search"], queryFn: () => fetcher<SearchResponse>("/api/admin/seo/search") })
  const sync = useSeoAction<undefined, { result: { pages: number; queries: number; inspected: number } }>("post", "/api/admin/seo/gsc", (r) => `Synced ${r.result.pages} pages, ${r.result.queries} queries, ${r.result.inspected} index checks.`)

  if (q.isError) return <ErrorNote error={q.error} />
  if (!q.data) {
    return (
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-[24rem] lg:col-span-12" />
        <Skeleton className="h-80 lg:col-span-7" />
        <Skeleton className="h-80 lg:col-span-5" />
      </div>
    )
  }
  const d = q.data
  const s = d.summary
  const templates = [...new Set(d.vitals.map((v) => v.template))]

  if (!d.gscConfigured) {
    return (
      <Section title="Google search">
        <div className="grid gap-8 py-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div>
            <p className="font-display text-[27px] font-bold leading-tight text-foreground">See what Google sees</p>
            <p className="mt-2 max-w-xl text-[16px] leading-relaxed text-muted-foreground">
              Connect Search Console to bring clicks, queries, positions and index status for every page onto the desk. It syncs once a day and costs nothing.
            </p>
            <Button className="mt-5" onClick={() => onNavigate("settings")}>
              Connect Search Console <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
          <ol className="space-y-3 border-l-2 border-foreground pl-5">
            {["Create a service account in Google Cloud and download its key", "Paste the key in Settings → Connections", "Add the account's email as a user in Search Console", "Press Test and pick your property"].map((step, i) => (
              <li key={step} className="flex gap-3 text-[15px] text-foreground">
                <span className="font-display text-[19px] font-bold leading-none text-muted-foreground">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </Section>
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <Section
        title="Google search"
        description={s ? `Last 28 days, ${fmtRange(s.range.startDate)} to ${fmtRange(s.range.endDate)}. Synced ${ago(d.lastGscAt)}; refreshes daily.` : `Synced ${ago(d.lastGscAt)}.`}
        actions={
          <Button size="sm" variant="outline" disabled={sync.isPending} onClick={() => sync.mutate(undefined)}>
            {sync.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
            Sync now
          </Button>
        }
        className="lg:col-span-12"
        flush
      >
        {!s ? (
          <div className="px-4 pb-5 sm:px-5">
            <Empty title="Waiting for the first sync">Press Sync now, or wait for tonight's run.</Empty>
          </div>
        ) : (
          <>
            <FigureStrip cols={4}>
              <Figure label="Clicks" value={n(s.totals.clicks)} />
              <Figure label="Impressions" value={n(s.totals.impressions)} />
              <Figure label="Click-through rate" value={pct(s.totals.ctr, 1)} />
              <Figure label="Average position" value={s.totals.position.toFixed(1)} note={s.totals.position <= 10 ? "Page one on average" : "Below page one on average"} />
            </FigureStrip>
            {/* Two measures, two charts: never two scales on one. */}
            <div className="grid gap-6 px-4 py-5 sm:px-5 md:grid-cols-2">
              <div>
                <SubHead>Clicks per day</SubHead>
                <TrafficChart data={s.series} series={[{ key: "clicks", label: "Clicks", color: "var(--data-1)" }]} height={180} />
              </div>
              <div>
                <SubHead>Impressions per day</SubHead>
                <TrafficChart data={s.series} series={[{ key: "impressions", label: "Impressions", color: "var(--color-ink-2)" }]} height={180} />
              </div>
            </div>
            {s.appearance.length > 0 && (
              <div className="border-t border-rule px-4 py-3 sm:px-5">
                <p className="mb-2 font-mono text-[13.5px] text-muted-foreground">Rich results won</p>
                <ul className="flex flex-wrap gap-2">
                  {s.appearance.map((a) => (
                    <li key={a.type} className="border border-rule px-2.5 py-1 font-mono text-[13.5px]">
                      <span className="text-foreground">{a.type.replace(/_/g, " ").toLowerCase()}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {n(a.clicks)} clicks · {n(a.impressions)} impr.
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </Section>

      <Section title="Quick wins" description="Ranked 4 to 20 with real impressions. A sharper title or description can lift these onto page one." className="lg:col-span-7" flush>
        {d.quickWins.length === 0 ? (
          <div className="px-4 pb-5 sm:px-5">
            <Empty>No near-miss queries right now.</Empty>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-[15px]">
              <thead>
                <tr>
                  <th className={TH}>Query and page</th>
                  <th className={TH}>Position</th>
                  <th className={`${TH} text-right`}>Impr.</th>
                  <th className={`${TH} text-right`}>CTR</th>
                </tr>
              </thead>
              <tbody>
                {d.quickWins.map((w) => (
                  <tr key={w.id} className="hover:bg-paper-2/50">
                    <td className={cn(TD, "max-w-[20rem]")}>
                      <p className="truncate font-semibold text-foreground">{w.query}</p>
                      <PathLink path={w.page} className="font-mono text-[13px] text-muted-foreground" />
                    </td>
                    <td className={TD}>
                      <PositionTrack position={w.position} />
                    </td>
                    <td className={cn(TD, NUM)}>{n(w.impressions)}</td>
                    <td className={cn(TD, NUM)}>{pct(w.ctr, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Top queries" className="lg:col-span-5" flush>
        {d.topQueries.length === 0 ? (
          <div className="px-4 pb-5 sm:px-5">
            <Empty>No queries yet.</Empty>
          </div>
        ) : (
          <table className="w-full border-collapse text-[15px]">
            <thead>
              <tr>
                <th className={TH}>Query</th>
                <th className={`${TH} text-right`}>Clicks</th>
                <th className={`${TH} text-right`}>Pos.</th>
              </tr>
            </thead>
            <tbody>
              {d.topQueries.slice(0, 15).map((r) => (
                <tr key={r.query} className="hover:bg-paper-2/50">
                  <td className={cn(TD, "max-w-[14rem] truncate")} title={`${n(r.impressions)} impressions`}>
                    {r.query}
                  </td>
                  <td className={cn(TD, NUM, "font-semibold")}>{n(r.clicks)}</td>
                  <td className={cn(TD, NUM, r.position > 10 && "text-brick")}>{r.position?.toFixed(1) ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Pages competing with each other" description="Several of your pages rank for the same query. Merge them, or link them and set a canonical." className="lg:col-span-7">
        {d.cannibalization.length === 0 ? (
          <Empty>No query has competing pages.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {d.cannibalization.slice(0, 12).map((c) => (
              <li key={c.query} className="py-3">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-foreground">{c.query}</span>
                  <span className="font-mono text-[13px] text-muted-foreground">
                    {c.pages} pages · {n(c.impressions)} impr.
                  </span>
                </p>
                <ul className="mt-1.5 space-y-1 border-l-2 border-rule pl-3">
                  {c.rows.map((r) => (
                    <li key={r.page} className="flex items-center justify-between gap-3 font-mono text-[13.5px]">
                      <PathLink path={r.page} className="min-w-0 text-muted-foreground" />
                      <PositionTrack position={r.position} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Index coverage" description="Google's verdict on your most visited pages, re-checked weekly." className="lg:col-span-5">
        {d.coverage.length === 0 ? (
          <Empty>No index checks yet. They run with the daily sync.</Empty>
        ) : (
          <>
            <BarList items={d.coverage} value={(c) => c.pages} label={(c) => c.status ?? "Unknown"} accent={(c) => /not|error|excluded|blocked/i.test(c.status ?? "")} />
            {d.notIndexed.length > 0 && (
              <div className="mt-4">
                <SubHead aside={`${d.notIndexed.length}`}>Read by visitors, missing from Google</SubHead>
                <ul className="divide-y divide-rule">
                  {d.notIndexed.map((p) => (
                    <li key={p.path}>
                      <button type="button" onClick={() => onOpen(p.entityType, p.entityId)} className="flex w-full items-center justify-between gap-3 px-1 py-2 text-left hover:bg-paper-2/60">
                        <span className="min-w-0 truncate text-[15px] text-foreground">{p.title}</span>
                        <Tag tone="accent" className="max-w-[10rem] truncate">
                          {p.indexStatus}
                        </Tag>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </Section>

      <Section title="Speed by page type" description="Core Web Vitals at the 75th percentile from real visitors, last 7 days. Pages that pass are favoured by Google." className="lg:col-span-12" flush>
        {templates.length === 0 ? (
          <div className="px-4 pb-5 sm:px-5">
            <Empty>Not enough visits measured yet.</Empty>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[15px]">
              <thead>
                <tr>
                  <th className={TH}>Page type</th>
                  {METRICS.map(([m, l]) => (
                    <th key={m} className={TH} title={`Good: ${fmtVital(m, GOOD[m])} or less`}>
                      {m} <span className="font-normal text-muted-foreground/80">· {l}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {templates.map((t) => (
                  <tr key={t}>
                    <td className={cn(TD, "font-mono text-[14px] font-semibold")}>{t}</td>
                    {METRICS.map(([m]) => {
                      const v = d.vitals.find((x) => x.template === t && x.metric === m)
                      if (!v) return <td key={m} className={cn(TD, "font-mono text-[13.5px] text-muted-foreground")}>-</td>
                      const good = v.p75 <= GOOD[m]
                      return (
                        <td key={m} className={TD} title={`${n(v.samples)} samples · good is ${fmtVital(m, GOOD[m])} or less`}>
                          <span className="flex items-center gap-2 font-mono text-[14px] tabular-nums">
                            <span aria-hidden className={cn("h-2 w-2", good ? "bg-foreground" : "bg-brick")} />
                            <span className={cn("font-semibold", !good && "text-brick")}>{fmtVital(m, v.p75)}</span>
                            <span className="text-[12.5px] text-muted-foreground">{good ? "good" : "slow"}</span>
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  )
}
