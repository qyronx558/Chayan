"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Check, Loader2, Minus, Play, TriangleAlert } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { ago, BarList, type DeskTab, Empty, ErrorNote, Figure, FigureStrip, n, Notice, PathLink, pct, Score, Section, SEO_KEY, Segmented, StatusMark, SubHead, Tag, TD, TH, typeLabel, useSeoAction } from "./shared"
import { TrafficChart } from "./TrafficChart"

interface AiResponse {
  traffic: {
    sources: { src: string; n: number }[]
    engines: { engine: string; visits: number }[]
    aiPages: { path: string; visits: number }[]
    series: Record<string, number | string>[]
  }
  shareOfVoice: {
    checks: number
    ourShare: number
    domains: { domain: string; citations: number; share: number; ours: boolean; competitor: boolean }[]
    byEngine: { engine: string; checks: number; cited: number; rate: number }[]
  }
  recent: { id: string; keyword: string; engine: string; cited: boolean; position: number | null; sources: string[]; error: string | null; createdAt: string }[]
  keywords: { id: string; keyword: string; aiCitedRate: number | null; lastCheckedAt: string | null }[]
  lowAi: { entityType: string; entityId: string; path: string; title: string; aiScore: number; views7d: number }[]
  readiness: { type: string; avgAi: number; pages: number }[]
  crawlers: { name: string; owner: string; purpose: string; allowed: boolean }[]
  engines: { id: string; label: string; enabled: boolean }[]
  visibilityEnabled: boolean
}

/** Bots that fetch pages to answer a live question: blocking them stops citations. */
const ANSWER_BOTS = /search|perplexitybot|chatgpt-user|user$/i

export function AiTab({ onOpen, onNavigate }: { onOpen: (type: string, id: string) => void; onNavigate: (t: DeskTab) => void }) {
  const [days, setDays] = useState(28)
  const q = useQuery({ queryKey: [...SEO_KEY, "ai", days], queryFn: () => fetcher<AiResponse>(`/api/admin/seo/ai?days=${days}`) })
  const saveBots = useSeoAction<{ aiBots: Record<string, boolean> }>("patch", "/api/admin/seo/settings", "Crawler rules saved. robots.txt updates within minutes.")
  const check = useSeoAction<{ keywords?: string[] }, { result: { checked: number; cited: number; skipped?: string } }>(
    "post",
    "/api/admin/seo/visibility",
    (r) => r.result.skipped ?? `Checked ${r.result.checked}: cited in ${r.result.cited}.`
  )

  if (q.isError) return <ErrorNote error={q.error} />
  if (!q.data) {
    return (
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-[26rem] lg:col-span-12" />
        <Skeleton className="h-80 lg:col-span-7" />
        <Skeleton className="h-80 lg:col-span-5" />
      </div>
    )
  }
  const d = q.data
  const total = d.traffic.sources.reduce((s, r) => s + r.n, 0)
  const ai = d.traffic.sources.find((s) => s.src === "ai")?.n ?? 0
  const search = d.traffic.sources.find((s) => s.src === "search")?.n ?? 0
  const bots = Object.fromEntries(d.crawlers.map((c) => [c.name, c.allowed]))
  const oldest = [...d.keywords].sort((a, b) => (a.lastCheckedAt ?? "").localeCompare(b.lastCheckedAt ?? "")).slice(0, 3).map((k) => k.keyword)
  const anyEngine = d.engines.some((e) => e.enabled)
  const blockedAnswerBots = d.crawlers.filter((c) => !c.allowed && ANSWER_BOTS.test(c.name))

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* AI traffic */}
      <Section
        title="Readers sent by AI answers"
        description="Visits from ChatGPT, Perplexity, Gemini, Copilot, Claude and others, next to classic search."
        actions={<Segmented label="Range" value={days} onChange={setDays} options={[7, 28, 90].map((v) => ({ value: v, label: `${v} d` }))} />}
        className="lg:col-span-12"
        flush
      >
        <FigureStrip cols={4}>
          <Figure label="From AI answers" value={n(ai)} note={total ? `${pct(ai / total, 1)} of all visits` : "no visits yet"} />
          <Figure label="From search" value={n(search)} note={total ? `${pct(search / total, 1)} of all visits` : "no visits yet"} />
          <Figure label="AI for every 100 search" value={search ? Math.round((ai / search) * 100) : "-"} note="Rises as answer engines grow" />
          <Figure label="Top AI engine" value={<span className="text-[24px]">{d.traffic.engines[0]?.engine ?? "-"}</span>} note={d.traffic.engines[0] ? `${n(d.traffic.engines[0].visits)} visits` : "none yet"} />
        </FigureStrip>
        <div className="grid gap-6 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <TrafficChart
            data={d.traffic.series}
            series={[
              { key: "search", label: "Search" },
              { key: "ai", label: "AI answers" },
              { key: "social", label: "Social & chat" },
              { key: "direct", label: "Direct" },
            ]}
          />
          <div className="space-y-5">
            <div>
              <SubHead>By engine</SubHead>
              {d.traffic.engines.length === 0 ? <p className="font-mono text-[12px] text-muted-foreground">No AI referrals yet.</p> : <BarList items={d.traffic.engines} value={(e) => e.visits} label={(e) => e.engine} />}
            </div>
            <div>
              <SubHead>Pages they land on</SubHead>
              {d.traffic.aiPages.length === 0 ? (
                <p className="font-mono text-[12px] text-muted-foreground">None yet.</p>
              ) : (
                <ul className="divide-y divide-rule">
                  {d.traffic.aiPages.slice(0, 6).map((p) => (
                    <li key={p.path} className="flex items-baseline justify-between gap-3 py-1.5 font-mono text-[12px]">
                      <PathLink path={p.path} className="min-w-0 text-foreground" />
                      <span className="shrink-0 tabular-nums text-muted-foreground">{n(p.visits)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </Section>

      {/* Citations */}
      <Section
        title="Citation tracker"
        description={`Asks AI engines your tracked keywords and records whether this site is cited. ${d.visibilityEnabled ? "Runs daily." : "Daily runs are off in Settings."}`}
        actions={
          <Button size="sm" variant="outline" disabled={check.isPending || !oldest.length || !anyEngine} onClick={() => check.mutate({ keywords: oldest })} title="Ask the 3 keywords checked longest ago">
            {check.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Play className="mr-1.5 h-4 w-4" />}
            Check 3 now
          </Button>
        }
        className="lg:col-span-7"
      >
        <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1.5">
          {d.engines.map((e) => (
            <li key={e.id} className="flex items-center gap-1.5 font-mono text-[12px]">
              <StatusMark on={e.enabled} label={e.enabled ? "connected" : "not connected"} />
              <span className={e.enabled ? "text-foreground" : "text-muted-foreground"}>{e.label}</span>
            </li>
          ))}
          {!anyEngine && (
            <li>
              <button type="button" onClick={() => onNavigate("settings")} className="font-mono text-[12px] font-medium text-brick underline underline-offset-4">
                Connect an engine
              </button>
            </li>
          )}
        </ul>

        {d.keywords.length === 0 ? (
          <Empty title="No keywords tracked" action={<Button size="sm" variant="outline" onClick={() => onNavigate("keywords")}>Add keywords</Button>}>
            Add the searches you want to win, and the tracker asks each engine about them every day.
          </Empty>
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <div>
                <p className="font-mono text-[12px] text-muted-foreground">Cited, last 30 days</p>
                <p className="mt-1 font-display text-[44px] font-bold leading-none tabular-nums text-foreground">{pct(d.shareOfVoice.ourShare)}</p>
                <p className="mt-1.5 font-mono text-[11.5px] text-muted-foreground">
                  {n(d.shareOfVoice.checks)} answers · {n(d.keywords.length)} keywords
                </p>
              </div>
              {d.shareOfVoice.byEngine.length > 0 && (
                <BarList items={d.shareOfVoice.byEngine} value={(e) => e.rate} max={1} format={(v) => pct(v)} label={(e) => e.engine} note={(e) => `${e.cited} of ${e.checks} answers`} />
              )}
            </div>

            <div className="mt-5">
              <SubHead aside="newest first">Latest answers</SubHead>
              <ul className="max-h-80 divide-y divide-rule overflow-y-auto pr-1">
                {d.recent.map((r) => (
                  <li key={r.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-x-2 py-2">
                    <span className="mt-0.5" aria-hidden>
                      {r.error ? <TriangleAlert className="h-4 w-4 text-brick" /> : r.cited ? <Check className="h-4 w-4 text-foreground" /> : <Minus className="h-4 w-4 text-muted-foreground" />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] text-foreground">{r.keyword}</p>
                      {r.error ? (
                        <p className="truncate font-mono text-[11.5px] text-brick">{r.error}</p>
                      ) : (
                        r.sources.length > 0 && <p className="truncate font-mono text-[11.5px] text-muted-foreground">Cited: {r.sources.slice(0, 5).join(", ")}</p>
                      )}
                    </div>
                    <div className="text-right font-mono text-[11.5px]">
                      <p className={cn("font-semibold", r.cited ? "text-foreground" : "text-muted-foreground")}>{r.error ? "Failed" : r.cited ? `Cited #${r.position}` : "Not cited"}</p>
                      <p className="text-muted-foreground">
                        {r.engine} · {ago(r.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </Section>

      <Section title="Share of voice" description="Which sites AI engines cite for your keywords, 30 days. Competitors from Settings are marked." className="lg:col-span-5">
        {d.shareOfVoice.domains.length === 0 ? (
          <Empty>Run a few citation checks to see who AI engines trust.</Empty>
        ) : (
          <BarList
            items={d.shareOfVoice.domains}
            value={(r) => r.citations}
            accent={(r) => r.ours}
            note={(r) => `${pct(r.share)} of citations`}
            label={(r) => (
              <span className="flex min-w-0 items-center gap-2">
                <span className={cn("truncate", r.ours && "font-semibold")}>{r.domain}</span>
                {r.ours && <Tag tone="accent">you</Tag>}
                {r.competitor && <Tag>competitor</Tag>}
              </span>
            )}
          />
        )}
      </Section>

      {/* Readiness + crawlers */}
      <Section title="Weakest for AI answers" description="Pages missing a direct answer, FAQ, dates or a source. Open one and use “Draft with AI”." className="lg:col-span-7">
        <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          {d.readiness.map((r) => (
            <div key={r.type} className="min-w-0">
              <p className="truncate font-mono text-[11.5px] text-muted-foreground">{typeLabel(r.type)}</p>
              <Score value={r.avgAi} label={`${typeLabel(r.type)} AI readiness`} wide />
            </div>
          ))}
        </div>
        {d.lowAi.length === 0 ? (
          <Empty>No pages audited yet.</Empty>
        ) : (
          <ul className="divide-y divide-rule border-t border-rule">
            {d.lowAi.map((p) => (
              <li key={p.path}>
                <button type="button" onClick={() => onOpen(p.entityType, p.entityId)} className="flex w-full items-center justify-between gap-3 px-1 py-2.5 text-left hover:bg-paper-2/60">
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-medium text-foreground">{p.title}</span>
                    <span className="font-mono text-[11.5px] text-muted-foreground">
                      {typeLabel(p.entityType)} · {n(p.views7d)} views
                    </span>
                  </span>
                  <Score value={p.aiScore} label="AI readiness" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="AI crawlers" description="Who may read the site, written to robots.txt." className="lg:col-span-5" flush>
        {blockedAnswerBots.length > 0 && (
          <div className="px-4 pb-3 sm:px-5">
            <Notice tone="alert" icon={<TriangleAlert className="h-4 w-4" />}>
              {blockedAnswerBots.map((b) => b.name).join(", ")} {blockedAnswerBots.length === 1 ? "is" : "are"} blocked. Answer bots fetch pages to cite them, so blocking them stops citations.
            </Notice>
          </div>
        )}
        <table className="w-full border-collapse text-[14px]">
          <thead>
            <tr>
              <th className={TH}>Crawler</th>
              <th className={`${TH} text-right`}>Allowed</th>
            </tr>
          </thead>
          <tbody>
            {d.crawlers.map((c) => (
              <tr key={c.name}>
                <td className={TD}>
                  <p className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{c.name}</span>
                    <span className="font-mono text-[11.5px] text-muted-foreground">{c.owner}</span>
                    {ANSWER_BOTS.test(c.name) && <Tag title="Fetches pages to answer a live question">answers</Tag>}
                  </p>
                  <p className="font-mono text-[11.5px] text-muted-foreground">{c.purpose}</p>
                </td>
                <td className={cn(TD, "text-right")}>
                  <Switch checked={c.allowed} disabled={saveBots.isPending} aria-label={`Allow ${c.name}`} onCheckedChange={(v) => saveBots.mutate({ aiBots: { ...bots, [c.name]: v } })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-4 py-3 font-mono text-[11.5px] leading-relaxed text-muted-foreground sm:px-5">
          Also published for AI assistants:{" "}
          <a className="text-foreground underline underline-offset-4 hover:text-brick" href="/llms.txt" target="_blank" rel="noreferrer">
            /llms.txt
          </a>{" "}
          and{" "}
          <a className="text-foreground underline underline-offset-4 hover:text-brick" href="/llms-full.txt" target="_blank" rel="noreferrer">
            /llms-full.txt
          </a>
          .
        </p>
      </Section>
    </div>
  )
}
