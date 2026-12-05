"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2, Megaphone, RefreshCw, SlidersHorizontal } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Empty, ErrorNote, LiveDot, n, NUM, PathLink, Score, Section, SEO_KEY, Segmented, StackBar, SubHead, Tag, TD, TH, typeLabel, useSeoAction } from "./shared"

interface RadarRow {
  path: string
  recent: number
  base: number
  ai: number
  search: number
  social: number
  expected: number
  velocity: number
  breakout: boolean
  page: { entityType: string; entityId: string; title: string; seoScore: number; aiScore: number; lastPingedAt: string | null } | null
}

interface ViralResponse {
  hours: number
  threshold: number
  radar: RadarRow[]
  gaps: {
    zeroResults: { term: string; total: number; zero: number }[]
    rising: { term: string; recent: number; older: number; growth: number }[]
  }
  trends: { fetchedAt: string; items: { title: string; traffic: string; related: boolean }[] } | null
}

const WINDOWS = [1, 3, 6, 12, 24].map((h) => ({ value: h, label: `${h} h` }))

export function ViralTab({ onOpen }: { onOpen: (type: string, id: string) => void }) {
  const [hours, setHours] = useState(6)
  const [ideas, setIdeas] = useState<"missing" | "rising" | "trends">("missing")
  // Refetches every 5 min only while the tab is visible (react-query pauses hidden tabs).
  const q = useQuery({ queryKey: [...SEO_KEY, "viral", hours], queryFn: () => fetcher<ViralResponse>(`/api/admin/seo/viral?hours=${hours}`), refetchInterval: 300_000 })
  const promote = useSeoAction<{ entityType: string; entityId: string; feature: boolean; pin: boolean; days: number }>("post", "/api/admin/seo/promote", "On the homepage and re-sent to search engines.")
  const trends = useSeoAction<{ tasks: string[] }>("post", "/api/admin/seo/run", "Google Trends refreshed.")

  const controls = (
    <>
      <span className="hidden items-center gap-1.5 font-mono text-[12px] text-muted-foreground sm:inline-flex">
        <LiveDot /> Live · every 5 min
      </span>
      <Segmented label="Time window" value={hours} options={WINDOWS} onChange={setHours} />
      <Button size="sm" variant="ghost" onClick={() => q.refetch()} disabled={q.isFetching} aria-label="Refresh now" className="w-10 px-0">
        {q.isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
      </Button>
    </>
  )

  if (q.isError) return <ErrorNote error={q.error} />
  if (!q.data) {
    return (
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-[28rem] lg:col-span-8" />
        <Skeleton className="h-[28rem] lg:col-span-4" />
      </div>
    )
  }
  const d = q.data
  const breakouts = d.radar.filter((r) => r.breakout)
  const maxVelocity = Math.max(1, ...d.radar.map((r) => r.velocity))
  const promoteRow = (r: RadarRow) => r.page && promote.mutate({ entityType: r.page.entityType, entityId: r.page.entityId, feature: true, pin: r.breakout, days: 3 })

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-8">
        {/* Breaking */}
        {breakouts.length > 0 && (
          <section aria-label="Breaking now" className="grid gap-px border border-brick bg-brick sm:grid-cols-2 xl:grid-cols-3">
            {breakouts.slice(0, 3).map((r) => (
              <article key={r.path} className="flex flex-col bg-background p-4">
                <p className="flex items-center gap-2 font-mono text-[11.5px] font-semibold text-brick">
                  <LiveDot /> Breaking · {r.velocity}× its usual pace
                </p>
                <h3 className="mt-2 line-clamp-3 font-display text-[19px] font-bold leading-snug text-foreground">
                  {r.page ? (
                    <button type="button" className="text-left hover:underline hover:decoration-1 hover:underline-offset-4" onClick={() => onOpen(r.page!.entityType, r.page!.entityId)}>
                      {r.page.title}
                    </button>
                  ) : (
                    <PathLink path={r.path} />
                  )}
                </h3>
                <p className="mt-1.5 font-mono text-[12px] text-muted-foreground">
                  <span className="font-semibold text-foreground">{n(r.recent)}</span> views in {d.hours} h · {r.expected} expected
                </p>
                <div className="mt-3">
                  <StackBar
                    height={6}
                    parts={[
                      { key: "search", label: "Search", value: r.search },
                      { key: "ai", label: "AI", value: r.ai },
                      { key: "social", label: "Social", value: r.social },
                    ]}
                  />
                </div>
                {r.page && (
                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <span className="flex gap-3">
                      <Score value={r.page.seoScore} label="SEO" />
                      <Score value={r.page.aiScore} label="AI" />
                    </span>
                    <Button size="sm" disabled={promote.isPending} onClick={() => promoteRow(r)} title="Pin to the homepage slider for 3 days, refresh it and notify search engines">
                      <Megaphone className="mr-1.5 h-4 w-4" /> Promote
                    </Button>
                  </div>
                )}
              </article>
            ))}
          </section>
        )}

        {/* The wire */}
        <Section
          title="The wire"
          description={`Pages read more in the last ${d.hours} h than their 7-day pace predicts. A breakout is ${d.threshold}× the expected views and at least 10 views.`}
          actions={controls}
          flush
        >
          {d.radar.length === 0 ? (
            <div className="px-4 pb-5 sm:px-5">
              <Empty title="Quiet on the wire">No page has unusual traffic in this window. Try a longer window.</Empty>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-[14px]">
                <thead>
                  <tr>
                    <th className={TH}>Page</th>
                    <th className={`${TH} text-right`}>Views</th>
                    <th className={TH}>Pace vs usual</th>
                    <th className={TH}>From</th>
                    <th className={TH}>Readiness</th>
                    <th className={TH}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.radar.map((r) => (
                    <tr key={r.path} className="hover:bg-paper-2/50">
                      <td className={cn(TD, "max-w-[22rem]")}>
                        {r.page ? (
                          <button type="button" className="block max-w-full truncate text-left text-[14.5px] font-medium text-foreground hover:underline hover:decoration-1 hover:underline-offset-4" onClick={() => onOpen(r.page!.entityType, r.page!.entityId)}>
                            {r.page.title}
                          </button>
                        ) : (
                          <PathLink path={r.path} className="text-[14px]" />
                        )}
                        <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11.5px] text-muted-foreground">
                          {r.page ? typeLabel(r.page.entityType) : "Listing or other page"}
                          {r.breakout && <Tag tone="accent">breakout</Tag>}
                        </p>
                      </td>
                      <td className={cn(TD, NUM)}>
                        <span className="font-semibold text-foreground">{n(r.recent)}</span>
                        <span className="block text-[11px] text-muted-foreground">{r.expected} expected</span>
                      </td>
                      <td className={TD}>
                        <span className="flex items-center gap-2">
                          <span aria-hidden className="h-[5px] w-24 bg-paper-2">
                            <span className={cn("block h-full", r.breakout ? "bg-brick" : "bg-foreground/70")} style={{ width: `${Math.max(3, (r.velocity / maxVelocity) * 100)}%` }} />
                          </span>
                          <span className={cn("font-mono text-[12.5px] font-semibold tabular-nums", r.breakout && "text-brick")}>{r.velocity}×</span>
                        </span>
                      </td>
                      <td className={cn(TD, "font-mono text-[11.5px] text-muted-foreground")}>
                        <span className="whitespace-nowrap">
                          {n(r.search)} search · {n(r.ai)} AI · {n(r.social)} social
                        </span>
                      </td>
                      <td className={TD}>
                        {r.page ? (
                          <span className="flex flex-col gap-1">
                            <Score value={r.page.seoScore} label="SEO" />
                            <Score value={r.page.aiScore} label="AI" />
                          </span>
                        ) : (
                          <span className="font-mono text-[12px] text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className={cn(TD, "text-right")}>
                        {r.page && (
                          <Button size="sm" variant="ghost" disabled={promote.isPending} onClick={() => promoteRow(r)} title="Feature on the homepage for 3 days, refresh and notify search engines">
                            <Megaphone className="mr-1.5 h-4 w-4" /> Promote
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      {/* Story ideas */}
      <aside className="lg:col-span-4">
        <Section title="Story ideas" description="What readers want that the site does not have yet." className="lg:sticky lg:top-16">
          <div className="mb-3">
            <Segmented
              label="Idea source"
              value={ideas}
              onChange={setIdeas}
              options={[
                { value: "missing", label: "Not found" },
                { value: "rising", label: "Rising" },
                { value: "trends", label: "Trends" },
              ]}
            />
          </div>

          {ideas === "missing" && (
            <>
              <SubHead aside="14 days">Searched here, found nothing</SubHead>
              {d.gaps.zeroResults.length === 0 ? (
                <Empty>Every on-site search found something.</Empty>
              ) : (
                <IdeaList items={d.gaps.zeroResults.map((g) => ({ key: g.term, label: g.term, value: `${n(g.total)}×` }))} />
              )}
            </>
          )}

          {ideas === "rising" && (
            <>
              <SubHead aside="7 d vs prior 7 d">Rising on-site searches</SubHead>
              {d.gaps.rising.length === 0 ? <Empty>Nothing is rising this week.</Empty> : <IdeaList items={d.gaps.rising.map((g) => ({ key: g.term, label: g.term, value: `${g.older} → ${g.recent}`, hot: g.growth >= 3 }))} />}
            </>
          )}

          {ideas === "trends" && (
            <>
              <SubHead
                aside={
                  <button type="button" disabled={trends.isPending} onClick={() => trends.mutate({ tasks: ["trends"] })} className="inline-flex items-center gap-1 text-brick hover:underline disabled:opacity-50">
                    {trends.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Refresh
                  </button>
                }
              >
                Google Trends · India
              </SubHead>
              {!d.trends?.items.length ? (
                <Empty>Trends have not been fetched yet. They refresh daily.</Empty>
              ) : (
                <IdeaList
                  items={[...d.trends.items]
                    .sort((a, b) => Number(b.related) - Number(a.related))
                    .slice(0, 20)
                    .map((t) => ({ key: t.title, label: t.title, value: t.traffic, hot: t.related, muted: !t.related }))}
                />
              )}
              <p className="mt-3 flex items-start gap-1.5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                <SlidersHorizontal className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> Job and exam topics are marked and listed first.
              </p>
            </>
          )}
        </Section>
      </aside>
    </div>
  )
}

function IdeaList({ items }: { items: { key: string; label: string; value: string; hot?: boolean; muted?: boolean }[] }) {
  return (
    <ul className="divide-y divide-rule">
      {items.map((i) => (
        <li key={i.key} className="flex items-baseline justify-between gap-3 py-2">
          <span className={cn("min-w-0 text-[14px]", i.muted ? "text-muted-foreground" : "text-foreground")}>
            {i.hot && <span aria-hidden className="mr-1.5 inline-block h-1.5 w-1.5 -translate-y-0.5 bg-brick" />}
            {i.label}
          </span>
          <span className="shrink-0 font-mono text-[12px] tabular-nums text-muted-foreground">{i.value}</span>
        </li>
      ))}
    </ul>
  )
}
