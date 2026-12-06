"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowRight, Loader2, ScanSearch } from "lucide-react"
import { fetcher } from "@/lib/api"
import { useOverview as useAutopilotOverview } from "./autopilot/data"
import { Button } from "./autopilot/ui"
import { Skeleton } from "@/components/ui/skeleton"
import {
  AREA_LABEL,
  ago,
  BarList,
  type DeskTab,
  Empty,
  ErrorNote,
  Figure,
  FigureStrip,
  issueLabel,
  n,
  NUM,
  RankItem,
  RankList,
  Score,
  Section,
  SEO_KEY,
  Severity,
  StackBar,
  StatusMark,
  SubHead,
  TD,
  TH,
  typeLabel,
  useSeoAction,
} from "./shared"

export interface OverviewResponse {
  migrated: boolean
  overview?: {
    pages: number
    health: number
    avgSeo: number
    avgAi: number
    criticalPages: number
    traffic: Record<string, number | null>
    byType: { type: string; pages: number; avgSeo: number; avgAi: number; views7d: number; aiVisits7d: number; searchVisits7d: number; gscClicks: number }[]
    issues: { rule: string; severity: string; area: string; pages: number }[]
    top: { path: string; title: string; views7d: number; seoScore: number; aiScore: number; entityType: string; entityId: string }[]
    worst: { path: string; title: string; views7d: number; seoScore: number; criticalCount: number; entityType: string; entityId: string }[]
    eeat: { jobsWithOfficialSource: number; jobsHumanReviewed: number; blogsWithNamedAuthor: number }
  }
  status?: {
    lastScanAt: string | null
    lastScanResult: { scanned?: number; written?: number; durationMs?: number; mode?: string; capped?: boolean } | null
    lastPingAt: string | null
    lastGscAt: string | null
    gscConfigured: boolean
    geminiConfigured: boolean
    indexNowEnabled: boolean
    engines: { id: string; label: string; enabled: boolean }[]
    gscTotals: { clicks: number; impressions: number; ctr: number; position: number } | null
  }
}

const SEVERITY_ORDER: Record<string, number> = { critical: 0, warning: 1, info: 2 }

/** The front page's headline, written from the numbers the way an editor would. */
function headline(o: NonNullable<OverviewResponse["overview"]>): { head: string; deck: string } {
  const ai = o.traffic.aiVisits7d ?? 0
  const search = o.traffic.searchVisits7d ?? 0
  const head = o.criticalPages
    ? `${n(o.criticalPages)} ${o.criticalPages === 1 ? "page needs" : "pages need"} fixing before anything else`
    : o.health >= 80
      ? "Every page is in good shape for search"
      : "No critical problems; the scores have room to grow"
  const parts = [`Average SEO score ${o.avgSeo} and AI readiness ${o.avgAi} across ${n(o.pages)} live pages.`]
  if (search || ai) parts.push(`This week search sent ${n(search)} visits${ai ? ` and AI answer engines ${n(ai)}` : ""}.`)
  return { head, deck: parts.join(" ") }
}

function DeskRow({ on, label, note, action, onAction, always }: { on: boolean; label: string; note: string; action?: string; onAction?: () => void; always?: boolean }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <StatusMark on={on} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-tight text-foreground">{label}</p>
        <p className="truncate font-mono text-[13px] text-muted-foreground">{note}</p>
      </div>
      {(!on || always) && action && onAction && (
        <button type="button" onClick={onAction} className="shrink-0 font-mono text-[13.5px] font-semibold text-brick underline decoration-1 underline-offset-4 hover:decoration-2">
          {action}
        </button>
      )}
    </li>
  )
}

/** Coverage meter with a target tick. */
function Meter({ label, value, target }: { label: string; value: number; target: number }) {
  const short = value < target
  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] text-foreground">{label}</span>
        <span className={`font-mono text-[14.5px] font-semibold tabular-nums ${short ? "text-brick" : "text-foreground"}`}>{value}%</span>
      </div>
      <div className="relative mt-2 h-[5px] bg-paper-2" aria-hidden>
        <div className={`h-full ${short ? "bg-brick" : "bg-foreground"}`} style={{ width: `${Math.max(1.5, value)}%` }} />
        <span className="absolute -top-1 h-[13px] w-px bg-foreground" style={{ left: `${target}%` }} />
      </div>
      <p className="mt-1 font-mono text-[12.5px] text-muted-foreground">Target {target}%</p>
    </div>
  )
}

export function OverviewTab({ onOpen, onIssue, onNavigate }: { onOpen: (type: string, id: string) => void; onIssue: (rule: string) => void; onNavigate: (t: DeskTab) => void }) {
  const q = useQuery({ queryKey: [...SEO_KEY, "overview"], queryFn: () => fetcher<OverviewResponse>("/api/admin/seo/overview") })
  const run = useSeoAction<{ tasks: string[] }, { success: boolean }>("post", "/api/admin/seo/run", "Inventory built. Welcome to the desk.")

  if (q.isError) return <ErrorNote error={q.error} />
  if (!q.data) {
    return (
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-72 lg:col-span-8" />
        <Skeleton className="h-72 lg:col-span-4" />
        <Skeleton className="h-64 lg:col-span-7" />
        <Skeleton className="h-64 lg:col-span-5" />
      </div>
    )
  }
  if (!q.data.migrated || !q.data.overview || !q.data.status) {
    return (
      <Section title="The desk needs its tables">
        <Empty title="Database not migrated yet">
          Release the latest version (the deploy runs the migration), or run <code className="bg-paper-2 px-1 font-mono text-[14px]">npx prisma migrate deploy</code>, then reload this page.
        </Empty>
      </Section>
    )
  }

  const o = q.data.overview
  const s = q.data.status
  const t = o.traffic
  const busy = run.isPending

  if (o.pages === 0) {
    return (
      <Section title="Start here">
        <div className="mx-auto max-w-xl py-8 text-center">
          <p className="font-display text-[27px] font-bold leading-tight text-foreground">Nothing on the desk yet</p>
          <p className="mt-2 text-[16px] leading-relaxed text-muted-foreground">
            The first scan reads every live page, scores it for Google and for AI answers, and lists what to fix. It also runs by itself with the next scheduled job.
          </p>
          <Button className="mt-5" disabled={busy} onClick={() => run.mutate({ tasks: ["full-scan", "traffic"] })}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanSearch className="mr-2 h-4 w-4" />}
            {busy ? "Reading every page…" : "Build the inventory now"}
          </Button>
        </div>
      </Section>
    )
  }

  const { head, deck } = headline(o)
  const views = t.views7d ?? 0
  const search = t.searchVisits7d ?? 0
  const ai = t.aiVisits7d ?? 0
  const social = t.socialVisits7d ?? 0
  const rest = Math.max(0, views - search - ai - social)
  const issues = [...o.issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.pages - a.pages).slice(0, 10)
  const scan = s.lastScanResult

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Lead story */}
      <Section title="Today" className="lg:col-span-8" flush>
        <div className="px-4 pb-5 sm:px-5">
          <h2 className="max-w-3xl font-display text-[27px] font-bold leading-[1.15] text-foreground sm:text-[32px]">{head}</h2>
          <p className="mt-2 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">{deck}</p>
          {o.criticalPages > 0 && (
            <Button size="sm" variant="outline" className="mt-4" onClick={() => onIssue(issues.find((i) => i.severity === "critical")?.rule ?? "")}>
              See the critical pages <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          )}
        </div>
        <FigureStrip cols={4}>
          <Figure label="SEO score" value={o.avgSeo} note="Average, live pages" alert={o.avgSeo < 55} />
          <Figure label="AI readiness" value={o.avgAi} note="Answer-engine score" alert={o.avgAi < 55} />
          <Figure label="Critical pages" value={n(o.criticalPages)} note={`of ${n(o.pages)} live`} alert={o.criticalPages > 0} />
          <Figure label="Views, 7 days" value={n(views)} note={`${n(t.views24h)} in the last 24 h`} />
        </FigureStrip>
        <div className="px-4 py-4 sm:px-5">
          <SubHead aside="last 7 days">Where readers came from</SubHead>
          <StackBar
            parts={[
              { key: "search", label: "Search", value: search },
              { key: "ai", label: "AI answers", value: ai },
              { key: "social", label: "Social & chat apps", value: social },
              { key: "direct", label: "Direct & other", value: rest },
            ]}
          />
        </div>
      </Section>

      {/* Desk status */}
      <Section title="Desk status" description="What runs on its own, and what is connected." className="lg:col-span-4">
        <ul className="divide-y divide-rule">
          <DeskRow on={!!s.lastScanAt} label="Page audit" note={s.lastScanAt ? `${ago(s.lastScanAt)}${scan?.scanned !== undefined ? ` · ${n(scan.scanned)} read, ${n(scan.written)} changed` : ""}` : "not run yet"} />
          <DeskRow on={s.gscConfigured} label="Google Search Console" note={s.gscConfigured ? `synced ${ago(s.lastGscAt)}` : "clicks, queries, index status"} action="Connect" onAction={() => onNavigate("settings")} />
          <DeskRow on={s.indexNowEnabled} label="IndexNow" note={s.indexNowEnabled ? `last ping ${ago(s.lastPingAt)}` : "instant updates to Bing and ChatGPT search"} action="Turn on" onAction={() => onNavigate("settings")} />
          <AutopilotRow onOpen={() => onNavigate("autopilot")} />
          <DeskRow on={s.geminiConfigured} label="Gemini drafts" note={s.geminiConfigured ? "ready" : "AI-written titles, summaries, FAQ"} action="Connect" onAction={() => onNavigate("settings")} />
          {s.engines.map((e) => (
            <DeskRow key={e.id} on={e.enabled} label={`${e.label} citations`} note={e.enabled ? "tracked daily" : "is the site cited in answers?"} action="Connect" onAction={() => onNavigate("settings")} />
          ))}
        </ul>
        {s.gscTotals && (
          <div className="mt-4">
            <SubHead aside="28 days">Google</SubHead>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[13.5px]">
              {[
                ["Clicks", n(s.gscTotals.clicks)],
                ["Impressions", n(s.gscTotals.impressions)],
                ["CTR", `${(s.gscTotals.ctr * 100).toFixed(1)}%`],
                ["Position", s.gscTotals.position.toFixed(1)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 border-b border-dotted border-rule pb-1">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-semibold tabular-nums text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Section>

      {/* What to fix */}
      <Section title="What to fix" description="Worst first. Pick an issue to see every page that has it." className="lg:col-span-7">
        {issues.length === 0 ? (
          <Empty title="Clean sheet">The audit found nothing to fix.</Empty>
        ) : (
          <BarList
            items={issues}
            value={(i) => i.pages}
            onSelect={(i) => onIssue(i.rule)}
            accent={(i) => i.severity === "critical"}
            format={(v) => `${n(v)} ${v === 1 ? "page" : "pages"}`}
            label={(i) => (
              <span className="flex min-w-0 items-center gap-2.5">
                <Severity s={i.severity} compact />
                <span className="truncate">{issueLabel(i.rule)}</span>
                <span className="hidden shrink-0 font-mono text-[12.5px] text-muted-foreground sm:inline">{AREA_LABEL[i.area] ?? i.area}</span>
              </span>
            )}
          />
        )}
      </Section>

      <Section title="Fix first" description="Critical pages, most read first." className="lg:col-span-5">
        {o.worst.length === 0 ? (
          <Empty title="Nothing critical">No page has a critical issue right now.</Empty>
        ) : (
          <RankList>
            {o.worst.map((p) => (
              <RankItem key={p.path} onClick={() => onOpen(p.entityType, p.entityId)} aside={<Score value={p.seoScore} label="SEO" />}>
                <p className="truncate text-[15.5px] font-semibold text-foreground">{p.title}</p>
                <p className="font-mono text-[13px] text-muted-foreground">
                  {typeLabel(p.entityType)} · {n(p.views7d)} views · <span className="text-brick">{p.criticalCount} critical</span>
                </p>
              </RankItem>
            ))}
          </RankList>
        )}
      </Section>

      {/* Most read + trust */}
      <Section title="Most read this week" description="Your biggest pages and how ready they are." className="lg:col-span-7">
        {o.top.length === 0 ? (
          <Empty>No visits recorded yet.</Empty>
        ) : (
          <RankList>
            {o.top.map((p) => (
              <RankItem
                key={p.path}
                onClick={() => onOpen(p.entityType, p.entityId)}
                aside={
                  <span className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                    <Score value={p.seoScore} label="SEO" />
                    <Score value={p.aiScore} label="AI" />
                  </span>
                }
              >
                <p className="truncate text-[15.5px] font-semibold text-foreground">{p.title}</p>
                <p className="font-mono text-[13px] text-muted-foreground">
                  {typeLabel(p.entityType)} · {n(p.views7d)} views
                </p>
              </RankItem>
            ))}
          </RankList>
        )}
      </Section>

      <Section title="Trust signals" description="What Google and AI engines look for before they trust a source." className="lg:col-span-5">
        <div className="divide-y divide-rule">
          <Meter label="Jobs linking the official notice" value={o.eeat.jobsWithOfficialSource} target={90} />
          <Meter label="Jobs reviewed by a person" value={o.eeat.jobsHumanReviewed} target={50} />
          <Meter label="Guides with a named author" value={o.eeat.blogsWithNamedAuthor} target={80} />
        </div>
      </Section>

      {/* By type */}
      <Section title="By content type" className="lg:col-span-12" flush>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-[15px]">
            <thead>
              <tr>
                <th className={TH}>Type</th>
                <th className={`${TH} text-right`}>Live pages</th>
                <th className={TH}>SEO</th>
                <th className={TH}>AI readiness</th>
                <th className={`${TH} text-right`}>Views, 7 d</th>
                <th className={`${TH} text-right`}>From search</th>
                <th className={`${TH} text-right`}>From AI</th>
                <th className={`${TH} text-right`}>Google clicks</th>
              </tr>
            </thead>
            <tbody>
              {o.byType.map((r) => (
                <tr key={r.type} className="hover:bg-paper-2/50">
                  <td className={`${TD} font-semibold`}>{typeLabel(r.type)}</td>
                  <td className={`${TD} ${NUM}`}>{n(r.pages)}</td>
                  <td className={TD}>
                    <Score value={r.avgSeo} label="SEO" wide />
                  </td>
                  <td className={TD}>
                    <Score value={r.avgAi} label="AI" wide />
                  </td>
                  <td className={`${TD} ${NUM}`}>{n(r.views7d)}</td>
                  <td className={`${TD} ${NUM}`}>{n(r.searchVisits7d)}</td>
                  <td className={`${TD} ${NUM}`}>{n(r.aiVisits7d)}</td>
                  <td className={`${TD} ${NUM}`}>{n(r.gscClicks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  )
}

/** Autopilot at a glance: on or off, what waits for review, and its 30-day impact. */
function AutopilotRow({ onOpen }: { onOpen: () => void }) {
  const q = useAutopilotOverview()
  const d = q.data && q.data.migrated ? q.data : null
  if (!d) return null
  const note = d.settings.enabled
    ? `${n(d.pipeline.pending)} to review · ${n(d.kpis.applied30d)} live in 30 days${d.kpis.seoLift ? ` · +${d.kpis.seoLift} score` : ""}`
    : d.pipeline.pending
      ? `stopped · ${n(d.pipeline.pending)} drafts to review`
      : "AI agents that fix weak pages for you"
  return <DeskRow on={d.settings.enabled} label="SEO autopilot" note={note} action={d.pipeline.pending ? "Review" : "Open"} onAction={onOpen} always />
}
