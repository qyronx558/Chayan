"use client"

import { Fragment, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2, Plus, Trash2 } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { ago, Empty, ErrorNote, Figure, FigureStrip, n, NUM, PathLink, pct, PositionTrack, Section, SEO_KEY, Tag, TD, TH, useSeoAction } from "./shared"

interface Keyword {
  id: string
  keyword: string
  cluster: string | null
  targetPath: string | null
  clicks: number
  impressions: number
  position: number | null
  rankingPages: number
  aiCitedRate: number | null
  lastCheckedAt: string | null
}

const UNCLUSTERED = "No cluster"

export function KeywordsTab() {
  const q = useQuery({ queryKey: [...SEO_KEY, "keywords"], queryFn: () => fetcher<{ keywords: Keyword[] }>("/api/admin/seo/keywords") })
  const [text, setText] = useState("")
  const [cluster, setCluster] = useState("")
  const [target, setTarget] = useState("")
  const add = useSeoAction<{ keywords: string[]; cluster?: string; targetPath?: string }, { added: number }>("post", "/api/admin/seo/keywords", (r) => `Added ${r.added} keyword(s).`)
  const del = useSeoAction<{ id: string }>("delete", (b) => `/api/admin/seo/keywords?id=${encodeURIComponent(b.id)}`, "Keyword removed.")

  const parsed = text.split(/[\n,]+/).map((k) => k.trim().toLowerCase()).filter((k) => k.length >= 2)
  const submit = () => {
    if (!parsed.length) return
    add.mutate({ keywords: parsed, cluster: cluster || undefined, targetPath: target || undefined }, { onSuccess: () => setText("") })
  }

  const rows = q.data?.keywords ?? []
  const clusters = [...new Set(rows.map((r) => r.cluster ?? UNCLUSTERED))]
  const ranked = rows.filter((r) => r.position)
  const pageOne = ranked.filter((r) => (r.position ?? 99) <= 10).length
  const cited = rows.filter((r) => r.aiCitedRate !== null)
  const avgCited = cited.length ? cited.reduce((s, r) => s + (r.aiCitedRate ?? 0), 0) / cited.length : null
  const competing = rows.filter((r) => r.rankingPages > 1).length

  return (
    <div className="space-y-5">
      <Section title="Track a search" description="The searches you want to win in Google and in AI answers. Google numbers fill in daily; AI citations come from the citation tracker.">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-start">
          <label className="block">
            <span className="mb-1 block font-mono text-[12px] text-muted-foreground">Keywords, one per line or comma separated</span>
            <Textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && submit()}
              placeholder={"ssc cgl 2026 notification\nrrb ntpc result"}
              className="text-[14px]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-mono text-[12px] text-muted-foreground">Cluster</span>
            <Input value={cluster} onChange={(e) => setCluster(e.target.value)} placeholder="e.g. SSC" className="h-10" list="seo-clusters" />
            <datalist id="seo-clusters">
              {clusters.filter((c) => c !== UNCLUSTERED).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="block">
            <span className="mb-1 block font-mono text-[12px] text-muted-foreground">Page that should rank</span>
            <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="/apply/ssc-cgl-2026" className="h-10 font-mono text-[13px]" />
          </label>
          <div className="lg:pt-5">
            <Button onClick={submit} disabled={add.isPending || !parsed.length} className="w-full lg:w-auto">
              {add.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
              {parsed.length > 1 ? `Track ${parsed.length}` : "Track"}
            </Button>
          </div>
        </div>
      </Section>

      {q.isError ? (
        <ErrorNote error={q.error} />
      ) : !q.data ? (
        <Skeleton className="h-80" />
      ) : rows.length === 0 ? (
        <Section title="Tracked searches">
          <Empty title="Nothing tracked yet">Add the exam and job searches that matter most. Start with ten; you can group them into clusters like SSC, Railway or Banking.</Empty>
        </Section>
      ) : (
        <Section title="Tracked searches" description={`${n(rows.length)} keywords in ${clusters.length} ${clusters.length === 1 ? "cluster" : "clusters"}.`} flush>
          <FigureStrip cols={4}>
            <Figure label="On page one" value={`${pageOne}/${ranked.length || 0}`} note="of keywords with a position" />
            <Figure label="Google clicks" value={n(rows.reduce((s, r) => s + r.clicks, 0))} note="28 days, all keywords" />
            <Figure label="Cited by AI" value={avgCited === null ? "-" : pct(avgCited)} note="average across checked keywords" />
            <Figure label="Competing pages" value={competing} note="keywords with 2+ of your pages" alert={competing > 0} />
          </FigureStrip>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-[14px]">
              <thead>
                <tr>
                  <th className={TH}>Keyword</th>
                  <th className={TH}>Target page</th>
                  <th className={TH}>Google position</th>
                  <th className={`${TH} text-right`}>Clicks</th>
                  <th className={`${TH} text-right`}>Impr.</th>
                  <th className={TH}>Cited by AI</th>
                  <th className={TH}>
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {clusters.map((c) => {
                  const list = rows.filter((r) => (r.cluster ?? UNCLUSTERED) === c)
                  return (
                    <Fragment key={c}>
                      <tr>
                        <td colSpan={7} className="border-b border-rule bg-paper-2/60 px-4 py-2 sm:px-5">
                          <span className="font-display text-[15px] font-semibold text-foreground">{c}</span>
                          <span className="ml-2 font-mono text-[11.5px] text-muted-foreground">{list.length}</span>
                        </td>
                      </tr>
                      {list.map((r) => (
                        <tr key={r.id} className="group hover:bg-paper-2/50">
                          <td className={TD}>
                            <span className="flex items-center gap-2">
                              <span className="font-medium text-foreground">{r.keyword}</span>
                              {r.rankingPages > 1 && (
                                <Tag tone="accent" title="Several of your pages compete for this keyword">
                                  {r.rankingPages} pages compete
                                </Tag>
                              )}
                            </span>
                          </td>
                          <td className={cn(TD, "max-w-[14rem] font-mono text-[12px]")}>{r.targetPath ? <PathLink path={r.targetPath} className="text-muted-foreground" /> : <span className="text-muted-foreground">-</span>}</td>
                          <td className={TD}>
                            <PositionTrack position={r.position} />
                          </td>
                          <td className={cn(TD, NUM)}>{n(r.clicks)}</td>
                          <td className={cn(TD, NUM, "text-muted-foreground")}>{n(r.impressions)}</td>
                          <td className={TD} title={`Checked ${ago(r.lastCheckedAt)}`}>
                            {r.aiCitedRate === null ? (
                              <span className="font-mono text-[12px] text-muted-foreground">Not checked</span>
                            ) : (
                              <span className="flex items-center gap-2">
                                <span aria-hidden className="h-[5px] w-14 bg-paper-2">
                                  <span className="block h-full bg-foreground" style={{ width: `${Math.max(3, r.aiCitedRate * 100)}%` }} />
                                </span>
                                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{pct(r.aiCitedRate)}</span>
                              </span>
                            )}
                          </td>
                          <td className={cn(TD, "w-12 text-right")}>
                            <button
                              type="button"
                              aria-label={`Stop tracking ${r.keyword}`}
                              disabled={del.isPending}
                              onClick={() => del.mutate({ id: r.id })}
                              className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground opacity-60 transition hover:bg-paper-2 hover:text-brick group-hover:opacity-100 disabled:opacity-30"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  )
}
