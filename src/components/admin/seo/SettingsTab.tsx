"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2, Save, Send } from "lucide-react"
import { fetcher } from "@/lib/api"
import { Button } from "./autopilot/ui"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { SEO_ENTITY_TYPES, type SeoEntityType } from "@/lib/seo/types"
import { ago, ErrorNote, Section, SEO_KEY, Tag, typeLabel, useSeoAction } from "./shared"
import { ConnectionsPanel } from "./ConnectionsPanel"

type Templates = Partial<Record<SeoEntityType, { title?: string; description?: string; enabled?: boolean }>>

interface SettingsResponse {
  settings: {
    templates: Templates
    llmsAuto: boolean
    llmsIntro: string | null
    indexNowEnabled: boolean
    indexNowKey: string | null
    qualityGateEnabled: boolean
    qualityGateMinScore: number
    viralThreshold: number
    competitors: string[]
    visibilityEnabled: boolean
    visibilityPerRun: number
    reportEnabled: boolean
    reportEmail: string | null
    privateJobLimit: number
    scheduleEnabled: boolean
    lastScanAt: string | null
    lastPingAt: string | null
    lastReportAt: string | null
    updatedAt: string | null
  }
  defaults: { templates: Record<SeoEntityType, { title: string; description: string }>; tokens: string[]; llmsIntro: string }
}

const NAV = [
  ["connections", "Connections"],
  ["automation", "Automation"],
  ["ai-search", "AI search"],
  ["templates", "Templates"],
  ["report", "Weekly report"],
] as const

/** One setting: what it is and why on the left, the control on the right. */
function Row({ label, hint, children, htmlFor }: { label: string; hint?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="text-[15.5px] font-semibold text-foreground">
          {label}
        </label>
        {hint && <p className="mt-0.5 max-w-prose text-[14.5px] leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}

const unit = "font-mono text-[13.5px] text-muted-foreground"

function Form({ data }: { data: SettingsResponse }) {
  const s = data.settings
  const initial = {
    templates: s.templates,
    llmsAuto: s.llmsAuto,
    llmsIntro: s.llmsIntro ?? "",
    indexNowEnabled: s.indexNowEnabled,
    qualityGateEnabled: s.qualityGateEnabled,
    qualityGateMinScore: String(s.qualityGateMinScore),
    viralThreshold: String(s.viralThreshold),
    competitors: s.competitors.join(", "),
    visibilityEnabled: s.visibilityEnabled,
    visibilityPerRun: String(s.visibilityPerRun),
    reportEnabled: s.reportEnabled,
    reportEmail: s.reportEmail ?? "",
    privateJobLimit: String(s.privateJobLimit),
    scheduleEnabled: s.scheduleEnabled,
  }
  const [f, setF] = useState(initial)
  const dirty = JSON.stringify(f) !== JSON.stringify(initial)
  const save = useSeoAction<unknown>("patch", "/api/admin/seo/settings", "Settings saved.")
  const report = useSeoAction<{ tasks: string[] }, { results: { report?: { result?: { sent: boolean; reason?: string } } } }>("post", "/api/admin/seo/run", (r) =>
    r.results.report?.result?.sent ? "Report sent." : (r.results.report?.result?.reason ?? "Report not sent.")
  )

  const setTpl = (t: SeoEntityType, patch: { title?: string; description?: string; enabled?: boolean }) => setF((x) => ({ ...x, templates: { ...x.templates, [t]: { ...x.templates[t], ...patch } } }))

  const submit = () =>
    save.mutate({
      templates: f.templates,
      llmsAuto: f.llmsAuto,
      llmsIntro: f.llmsIntro.trim() || null,
      indexNowEnabled: f.indexNowEnabled,
      qualityGateEnabled: f.qualityGateEnabled,
      qualityGateMinScore: Number(f.qualityGateMinScore),
      viralThreshold: Number(f.viralThreshold),
      competitors: f.competitors.split(/[\s,]+/).map((c) => c.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "")).filter(Boolean),
      visibilityEnabled: f.visibilityEnabled,
      visibilityPerRun: Number(f.visibilityPerRun),
      reportEnabled: f.reportEnabled,
      reportEmail: f.reportEmail.trim(),
      privateJobLimit: Number(f.privateJobLimit),
      scheduleEnabled: f.scheduleEnabled,
    })

  const enabledTemplates = SEO_ENTITY_TYPES.filter((t) => f.templates[t]?.enabled).length

  return (
    <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
      {/* Contents */}
      <nav aria-label="Settings sections" className="hidden lg:block">
        <ol className="sticky top-16 space-y-0.5 border-l border-rule">
          {NAV.map(([id, label], i) => (
            <li key={id}>
              <a href={`#settings-${id}`} className="-ml-px flex items-baseline gap-2 border-l-2 border-transparent py-1.5 pl-3 text-[15px] text-muted-foreground transition-colors hover:border-foreground hover:text-foreground">
                <span className="font-mono text-[12.5px] tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="min-w-0 space-y-6 pb-24">
        <div id="settings-connections" className="scroll-mt-20">
          <ConnectionsPanel />
        </div>

        <Section id="settings-automation" title="Automation" description="What the desk does on its own, and how much database time it may use.">
          <div className="divide-y divide-rule border-t border-rule">
            <Row label="Scheduled SEO work" hint={`Every 6 hours with the job-feed run: scan changed pages, refresh traffic, notify search engines. Once a day also Search Console, trends, AI checks and the weekly report. Last scan ${ago(s.lastScanAt)}.`}>
              <Tag tone={f.scheduleEnabled ? "solid" : "plain"}>{f.scheduleEnabled ? "On" : "Paused"}</Tag>
              <Switch checked={f.scheduleEnabled} onCheckedChange={(v) => setF({ ...f, scheduleEnabled: v })} aria-label="Scheduled SEO work" />
            </Row>
            <Row label="IndexNow" hint={s.indexNowKey ? `Tells Bing, Yandex and ChatGPT search the moment a page changes. Key file: /indexnow-key.txt · last ping ${ago(s.lastPingAt)}.` : "Tells Bing, Yandex and ChatGPT search the moment a page changes. A key is created when you switch it on."}>
              <Switch checked={f.indexNowEnabled} onCheckedChange={(v) => setF({ ...f, indexNowEnabled: v })} aria-label="IndexNow" />
            </Row>
            <Row label="Quality gate for the content bot" hint="Bot posts that would be published automatically go to review instead when their SEO score is below the minimum." htmlFor="gate-min">
              <Input id="gate-min" className="h-9 w-20 text-right font-mono" type="number" min={0} max={100} value={f.qualityGateMinScore} onChange={(e) => setF({ ...f, qualityGateMinScore: e.target.value })} aria-label="Minimum score" />
              <span className={unit}>min score</span>
              <Switch checked={f.qualityGateEnabled} onCheckedChange={(v) => setF({ ...f, qualityGateEnabled: v })} aria-label="Quality gate" />
            </Row>
            <Row label="Breakout threshold" hint="A page is breaking out when it gets this many times its expected views." htmlFor="viral-threshold">
              <Input id="viral-threshold" className="h-9 w-20 text-right font-mono" type="number" step="0.5" min={1.2} max={50} value={f.viralThreshold} onChange={(e) => setF({ ...f, viralThreshold: e.target.value })} />
              <span className={unit}>× usual</span>
            </Row>
            <Row label="Private jobs audited" hint="The most-read live private jobs that get scored. There can be hundreds of thousands; more means more database time." htmlFor="pj-limit">
              <Input id="pj-limit" className="h-9 w-28 text-right font-mono" type="number" min={0} max={20000} value={f.privateJobLimit} onChange={(e) => setF({ ...f, privateJobLimit: e.target.value })} />
              <span className={unit}>pages</span>
            </Row>
          </div>
        </Section>

        <Section id="settings-ai-search" title="AI search" description="How the site shows up in AI answers.">
          <div className="divide-y divide-rule border-t border-rule">
            <Row label="Daily citation checks" hint="Each keyword costs one request per connected engine (Gemini, Perplexity, OpenAI)." htmlFor="vis-per-run">
              <Input id="vis-per-run" className="h-9 w-20 text-right font-mono" type="number" min={1} max={30} value={f.visibilityPerRun} onChange={(e) => setF({ ...f, visibilityPerRun: e.target.value })} />
              <span className={unit}>keywords a day</span>
              <Switch checked={f.visibilityEnabled} onCheckedChange={(v) => setF({ ...f, visibilityEnabled: v })} aria-label="Daily citation checks" />
            </Row>
            <Row label="Competitors" hint="Marked in share of voice." htmlFor="competitors">
              <Input id="competitors" className="h-9 w-full font-mono text-[14.5px] sm:w-80" value={f.competitors} placeholder="sarkariresult.com, freejobalert.com" onChange={(e) => setF({ ...f, competitors: e.target.value })} />
            </Row>
            <Row label="List latest content in llms.txt" hint="Off: only the section list is published for AI assistants.">
              <Switch checked={f.llmsAuto} onCheckedChange={(v) => setF({ ...f, llmsAuto: v })} aria-label="List latest content in llms.txt" />
            </Row>
            <div className="py-4">
              <label htmlFor="llms-intro" className="text-[15.5px] font-semibold text-foreground">
                Site summary for AI assistants
              </label>
              <p className="mt-0.5 text-[14.5px] text-muted-foreground">The first paragraph of /llms.txt. Leave empty to use the default below.</p>
              <Textarea id="llms-intro" rows={3} className="mt-2 text-[15px]" value={f.llmsIntro} placeholder={data.defaults.llmsIntro} onChange={(e) => setF({ ...f, llmsIntro: e.target.value })} maxLength={4000} />
            </div>
          </div>
        </Section>

        <Section
          id="settings-templates"
          title="Title and description templates"
          description={
            <>
              Applied to every page of a type unless the page has its own edit. A clause whose token is empty is dropped. Tokens:{" "}
              {data.defaults.tokens.map((t) => (
                <code key={t} className="mr-1 bg-paper-2 px-1 font-mono text-[13.5px] text-foreground">{`{${t}}`}</code>
              ))}
            </>
          }
          actions={<Tag>{enabledTemplates} of {SEO_ENTITY_TYPES.length} on</Tag>}
        >
          <div className="divide-y divide-rule border-t border-rule">
            {SEO_ENTITY_TYPES.map((t) => {
              const tpl = f.templates[t] ?? {}
              const def = data.defaults.templates[t]
              return (
                <div key={t} className="grid gap-3 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
                  <div className="flex items-center justify-between gap-2 md:flex-col md:items-start">
                    <p className="font-display text-[16px] font-bold text-foreground">{typeLabel(t)}</p>
                    <span className="flex items-center gap-2">
                      <Switch checked={!!tpl.enabled} onCheckedChange={(v) => setTpl(t, { enabled: v })} aria-label={`Use the ${typeLabel(t)} template`} />
                      <span className={unit}>{tpl.enabled ? "In use" : "Off"}</span>
                    </span>
                  </div>
                  <div className="space-y-2">
                    <Input className="h-9 font-mono text-[14.5px]" value={tpl.title ?? ""} placeholder={def.title} onChange={(e) => setTpl(t, { title: e.target.value })} aria-label={`${typeLabel(t)} title template`} />
                    <Input className="h-9 font-mono text-[14.5px]" value={tpl.description ?? ""} placeholder={def.description} onChange={(e) => setTpl(t, { description: e.target.value })} aria-label={`${typeLabel(t)} description template`} />
                    {!tpl.title && !tpl.description && (
                      <button type="button" className="font-mono text-[13.5px] text-brick underline underline-offset-4 hover:decoration-2" onClick={() => setTpl(t, { title: def.title, description: def.description })}>
                        Start from the suggested template
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </Section>

        <Section id="settings-report" title="Weekly report" description={`A short summary by email (the site's email service) and Telegram (connect it above). Last sent ${ago(s.lastReportAt)}.`}>
          <div className="divide-y divide-rule border-t border-rule">
            <Row label="Send every week" htmlFor="report-email">
              <Input id="report-email" className="h-9 w-full sm:w-72" type="email" value={f.reportEmail} placeholder="you@example.com" onChange={(e) => setF({ ...f, reportEmail: e.target.value })} />
              <Switch checked={f.reportEnabled} onCheckedChange={(v) => setF({ ...f, reportEnabled: v })} aria-label="Weekly report" />
            </Row>
            <Row label="Send one now" hint={dirty ? "Save first: the report uses the saved email." : "Goes to the saved email and Telegram chat."}>
              <Button size="sm" variant="outline" disabled={report.isPending || dirty} onClick={() => report.mutate({ tasks: ["report"] })}>
                {report.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
                Send now
              </Button>
            </Row>
          </div>
        </Section>
      </div>

      {/* Save bar: only when something changed */}
      {dirty && (
        <div role="region" aria-label="Unsaved changes" className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-xl items-center justify-between gap-3 border border-foreground bg-foreground px-4 py-2 text-background shadow-[4px_4px_0_0_var(--color-rule)] motion-safe:animate-fade-in-up">
          <span className="font-mono text-[14px]">You have unsaved changes</span>
          <span className="flex gap-1">
            <button type="button" onClick={() => setF(initial)} className="h-9 px-3 font-mono text-[14px] hover:bg-background/15">
              Discard
            </button>
            <button type="button" onClick={submit} disabled={save.isPending} className="inline-flex h-9 items-center gap-1.5 bg-background px-3 font-mono text-[14px] font-semibold text-foreground hover:bg-paper-2 disabled:opacity-60">
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save settings
            </button>
          </span>
        </div>
      )}
    </div>
  )
}

export function SettingsTab() {
  const q = useQuery({ queryKey: [...SEO_KEY, "settings"], queryFn: () => fetcher<SettingsResponse>("/api/admin/seo/settings") })
  if (q.isError) return <ErrorNote error={q.error} />
  if (!q.data) return <Skeleton className="h-[40rem]" />
  return <Form key={q.data.settings.updatedAt ?? "new"} data={q.data} />
}
