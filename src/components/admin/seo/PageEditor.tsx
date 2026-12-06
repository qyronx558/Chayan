"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowUpRight, Bot, Loader2, Megaphone, Plus, RotateCcw, Save, Sparkles, Trash2, TriangleAlert, X } from "lucide-react"
import { api, fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "./autopilot/ui"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { AGENT_BY_ID, AGENTS } from "@/lib/seo-agent/registry"
import type { AgentId } from "@/lib/seo-agent/types"
import type { ProposalRow } from "./autopilot/data"
import { AREA_LABEL, ago, ErrorNote, Figure, FigureStrip, issueLabel, n, Notice, NUM, Score, SEO_KEY, Severity, SubHead, Tag, TD, TH, typeLabel, useSeoAction } from "./shared"

interface Faq {
  q: string
  a: string
}

interface Overrides {
  metaTitle: string | null
  metaDescription: string | null
  focusKeyword: string | null
  canonical: string | null
  noindex: boolean
  ogImage: string | null
  tldr: string | null
  faq: Faq[]
}

interface DetailResponse {
  doc: {
    type: string
    id: string
    path: string
    title: string
    live: boolean
    metaTitle: string
    metaDescription: string
    autoDescription: boolean
    bodyPreview: string
    words: number
    officialLink: string | null
  }
  audit: { seoScore: number; aiScore: number; issues: { rule: string; severity: string; area: string; message: string }[] }
  overrides: Overrides | null
  metrics: Record<string, number | string | null> | null
  queries: { query: string; clicks: number; impressions: number; position: number }[]
  history: { id: string; action: string; at: string; by: string }[]
}

interface Suggestion {
  metaTitle: string
  metaDescription: string
  focusKeyword: string
  tldr: string
  faq: Faq[]
  ungrounded: string[]
}

const EMPTY: Overrides = { metaTitle: null, metaDescription: null, focusKeyword: null, canonical: null, noindex: false, ogImage: null, tldr: null, faq: [] }
const AREA_ORDER = ["seo", "ai", "schema", "eeat", "freshness"]
const SITE = (process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")

/** Length meter under a field: the target band is marked; the fill turns brick outside it. */
function LengthMeter({ value, min, max, cap }: { value: string; min: number; max: number; cap: number }) {
  const len = value.length
  const off = len > 0 && (len < min || len > max)
  return (
    <div className="mt-1.5 flex items-center gap-3" aria-live="polite">
      <div className="relative h-[3px] flex-1 bg-paper-2" aria-hidden>
        <span className="absolute inset-y-0 bg-paper-3" style={{ left: `${(min / cap) * 100}%`, width: `${((max - min) / cap) * 100}%` }} />
        <span className={cn("absolute inset-y-0 left-0", off ? "bg-brick" : "bg-foreground")} style={{ width: `${Math.min(100, (len / cap) * 100)}%` }} />
      </div>
      <span className={cn("shrink-0 font-mono text-[13px] tabular-nums", off ? "text-brick" : "text-muted-foreground")}>
        {len} / {min}–{max}
      </span>
    </div>
  )
}

function FieldLabel({ children, hint, htmlFor }: { children: React.ReactNode; hint?: string; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
      <span className="text-[15px] font-semibold text-foreground">{children}</span>
      {hint && <span className="font-mono text-[13px] text-muted-foreground">{hint}</span>}
    </label>
  )
}

/** A numbered editorial block inside the editor. */
function Block({ n: num, title, aside, children }: { n: string; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t-2 border-foreground pt-3">
      <header className="mb-4 flex items-baseline justify-between gap-3">
        <h3 className="flex items-baseline gap-2.5 font-display text-[19px] font-bold text-foreground">
          <span className="font-mono text-[13.5px] font-semibold tabular-nums text-muted-foreground">{num}</span>
          {title}
        </h3>
        {aside}
      </header>
      {children}
    </section>
  )
}

function Form({ data, type, id }: { data: DetailResponse; type: string; id: string }) {
  const o = data.overrides ?? EMPTY
  const initial = {
    metaTitle: o.metaTitle ?? "",
    metaDescription: o.metaDescription ?? "",
    focusKeyword: o.focusKeyword ?? "",
    canonical: o.canonical ?? "",
    ogImage: o.ogImage ?? "",
    noindex: o.noindex,
    tldr: o.tldr ?? "",
    faq: o.faq.length ? o.faq : [],
  }
  const [form, setForm] = useState(initial)
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const url = `/api/admin/seo/pages/${type}/${id}`
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)

  const save = useSeoAction<unknown, { audit: { seoScore: number; aiScore: number } }>("patch", url, (r) => `Saved. SEO ${r.audit.seoScore}, AI ${r.audit.aiScore}.`)
  const reset = useSeoAction("delete", url, "Edits cleared.")
  const revert = useSeoAction<{ logId: string }>("post", "/api/admin/seo/revert", "Change reverted.")
  const promote = useSeoAction<{ entityType: string; entityId: string; feature: boolean; pin: boolean; days: number }>("post", "/api/admin/seo/promote", "Promoted: on the homepage slider and re-sent to search engines.")

  const suggest = async () => {
    setSuggesting(true)
    try {
      const r = await api.post<{ suggestion: Suggestion }>(`${url}/suggest`)
      setSuggestion(r.suggestion)
    } catch (e) {
      toast((e as Error).message, "destructive")
    } finally {
      setSuggesting(false)
    }
  }
  const applySuggestion = () => {
    if (!suggestion) return
    setForm((f) => ({
      ...f,
      metaTitle: suggestion.metaTitle || f.metaTitle,
      metaDescription: suggestion.metaDescription || f.metaDescription,
      focusKeyword: suggestion.focusKeyword || f.focusKeyword,
      tldr: suggestion.tldr || f.tldr,
      faq: suggestion.faq.length ? suggestion.faq : f.faq,
    }))
    setSuggestion(null)
    toast("Draft copied into the form. Review it, then save.", "default")
  }

  const submit = () =>
    save.mutate({
      metaTitle: form.metaTitle,
      metaDescription: form.metaDescription,
      focusKeyword: form.focusKeyword,
      canonical: form.canonical,
      ogImage: form.ogImage,
      noindex: form.noindex,
      tldr: form.tldr,
      faq: form.faq.filter((f) => f.q.trim() && f.a.trim()),
    })

  const d = data.doc
  const m = data.metrics
  const previewTitle = form.metaTitle || d.metaTitle
  const previewDesc = form.metaDescription || d.metaDescription
  const answer = form.tldr.trim()
  const byArea = AREA_ORDER.map((a) => ({ area: a, items: data.audit.issues.filter((i) => i.area === a) })).filter((g) => g.items.length)
  const crumbs = d.path.split("/").filter(Boolean)

  return (
    <>
      {/* Header */}
      <div className="sticky top-0 z-20 border-b-2 border-foreground bg-background px-5 pb-4 pt-5 sm:px-7">
        <div className="flex flex-wrap items-center gap-2 pr-10">
          <Tag tone="solid">{typeLabel(type)}</Tag>
          {!d.live && <Tag>not live</Tag>}
          {form.noindex && <Tag tone="accent">hidden from search</Tag>}
          {data.overrides && <Tag>edited</Tag>}
        </div>
        <SheetTitle className="mt-2 line-clamp-2 pr-10 font-display text-[23px] font-bold leading-tight text-foreground sm:text-[25px]">{d.title}</SheetTitle>
        <SheetDescription asChild>
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href={d.path} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate font-mono text-[13.5px] text-muted-foreground hover:text-brick">
              {d.path} <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden />
            </a>
            <span className="flex items-center gap-4 font-mono text-[13px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                SEO <Score value={data.audit.seoScore} label="SEO" />
              </span>
              <span className="flex items-center gap-1.5">
                AI <Score value={data.audit.aiScore} label="AI readiness" />
              </span>
            </span>
          </div>
        </SheetDescription>
      </div>

      <div className="grid gap-8 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* Left: facts, checklist, editing */}
        <div className="min-w-0 space-y-8">
          {m && (
            <div className="border border-rule">
              <FigureStrip cols={3} className="border-y-0">
                <Figure label="Views, 7 d" value={n(Number(m.views7d))} note={`${Number(m.velocity).toFixed(1)}× usual pace`} alert={Number(m.velocity) >= 2} />
                <Figure label="From search · AI" value={`${n(Number(m.searchVisits7d))} · ${n(Number(m.aiVisits7d))}`} />
                <Figure label="Google" value={m.gscPosition ? Number(m.gscPosition).toFixed(1) : "-"} note={`${n(Number(m.gscClicks))} clicks · position`} />
              </FigureStrip>
              {m.indexStatus && (
                <p className="border-t border-rule px-4 py-2 font-mono text-[13px] text-muted-foreground sm:px-5">
                  Google index: <span className="text-foreground">{String(m.indexStatus)}</span> · checked {ago(m.indexCheckedAt as string)}
                </p>
              )}
            </div>
          )}

          <Block n="01" title="Checklist" aside={<span className="font-mono text-[13.5px] text-muted-foreground">{data.audit.issues.length ? `${data.audit.issues.length} to fix` : "all clear"}</span>}>
            {byArea.length === 0 ? (
              <p className="text-[15px] text-muted-foreground">Nothing to fix on this page.</p>
            ) : (
              <div className="space-y-4">
                {byArea.map((g) => (
                  <div key={g.area}>
                    <SubHead aside={`${g.items.length}`}>{AREA_LABEL[g.area] ?? g.area}</SubHead>
                    <ul className="space-y-2.5">
                      {g.items.map((i) => (
                        <li key={i.rule} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3">
                          <Severity s={i.severity} />
                          <div>
                            <p className="text-[15px] font-semibold leading-snug text-foreground">{issueLabel(i.rule)}</p>
                            <p className="text-[14.5px] leading-snug text-muted-foreground">{i.message}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Block>

          {suggestion && (
            <section className="border-2 border-foreground">
              <header className="flex items-center justify-between gap-3 border-b border-foreground bg-foreground px-4 py-2 text-background">
                <span className="flex items-center gap-2 font-mono text-[14px] font-semibold">
                  <Sparkles className="h-4 w-4" aria-hidden /> AI draft · not saved
                </span>
                <button type="button" aria-label="Discard draft" onClick={() => setSuggestion(null)} className="inline-flex h-7 w-7 items-center justify-center hover:bg-background/15">
                  <X className="h-4 w-4" />
                </button>
              </header>
              <div className="space-y-3 p-4">
                {suggestion.ungrounded.length > 0 && (
                  <Notice tone="alert" icon={<TriangleAlert className="h-4 w-4" />}>
                    Check these numbers before using the draft. They are not on the page: <span className="font-mono font-semibold">{suggestion.ungrounded.join(", ")}</span>
                  </Notice>
                )}
                <dl className="divide-y divide-rule text-[15px]">
                  {[
                    ["Title", suggestion.metaTitle],
                    ["Description", suggestion.metaDescription],
                    ["Keyword", suggestion.focusKeyword],
                    ["Quick answer", suggestion.tldr],
                  ].map(([k, v]) => (
                    <div key={k} className="grid gap-1 py-2 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-3">
                      <dt className="font-mono text-[13.5px] text-muted-foreground">{k}</dt>
                      <dd className="text-foreground">{v || <span className="text-muted-foreground">-</span>}</dd>
                    </div>
                  ))}
                  {suggestion.faq.length > 0 && (
                    <div className="grid gap-1 py-2 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-3">
                      <dt className="font-mono text-[13.5px] text-muted-foreground">FAQ</dt>
                      <dd className="space-y-1.5">
                        {suggestion.faq.map((f, i) => (
                          <p key={i}>
                            <span className="font-semibold">{f.q}</span> <span className="text-muted-foreground">{f.a}</span>
                          </p>
                        ))}
                      </dd>
                    </div>
                  )}
                </dl>
                <div className="flex gap-2">
                  <Button size="sm" onClick={applySuggestion}>
                    Use this draft
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSuggestion(null)}>
                    Discard
                  </Button>
                </div>
              </div>
            </section>
          )}

          <Block
            n="02"
            title="Search listing"
            aside={
              <Button size="sm" variant="ghost" onClick={suggest} disabled={suggesting} className="h-9">
                {suggesting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
                {suggesting ? "Drafting…" : "Draft with AI"}
              </Button>
            }
          >
            <div className="space-y-5">
              <div>
                <FieldLabel htmlFor="seo-title" hint="leave empty to keep the page's own">
                  Title
                </FieldLabel>
                <Input id="seo-title" value={form.metaTitle} placeholder={d.metaTitle} onChange={(e) => setForm({ ...form, metaTitle: e.target.value })} maxLength={120} className="h-10 text-[15.5px]" />
                <LengthMeter value={form.metaTitle} min={35} max={65} cap={90} />
              </div>
              <div>
                <FieldLabel htmlFor="seo-desc" hint={d.autoDescription ? "the page's own is auto-written" : undefined}>
                  Description
                </FieldLabel>
                <Textarea id="seo-desc" rows={3} value={form.metaDescription} placeholder={d.metaDescription} onChange={(e) => setForm({ ...form, metaDescription: e.target.value })} maxLength={320} className="text-[15.5px]" />
                <LengthMeter value={form.metaDescription} min={120} max={160} cap={200} />
              </div>
              <div>
                <FieldLabel htmlFor="seo-kw" hint="the one search this page should win">
                  Focus keyword
                </FieldLabel>
                <Input id="seo-kw" value={form.focusKeyword} placeholder="ssc cgl 2026 notification" onChange={(e) => setForm({ ...form, focusKeyword: e.target.value })} maxLength={120} className="h-10 font-mono text-[15px]" />
              </div>
            </div>
          </Block>

          <Block n="03" title="Answer content" aside={<span className="font-mono text-[13px] text-muted-foreground">shown on the page</span>}>
            <div className="space-y-5">
              <div>
                <FieldLabel htmlFor="seo-tldr" hint="what AI engines quote">
                  Quick answer
                </FieldLabel>
                <Textarea id="seo-tldr" rows={3} value={form.tldr} onChange={(e) => setForm({ ...form, tldr: e.target.value })} maxLength={1000} placeholder="Two sentences: who can apply, how many posts, the last date and where." className="text-[15.5px]" />
                <LengthMeter value={form.tldr} min={80} max={320} cap={400} />
              </div>

              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-semibold text-foreground">
                    Questions and answers <span className="font-mono text-[13px] font-normal text-muted-foreground">{form.faq.length}/12 · adds FAQ rich results</span>
                  </span>
                  <Button type="button" size="sm" variant="ghost" className="h-9" disabled={form.faq.length >= 12} onClick={() => setForm({ ...form, faq: [...form.faq, { q: "", a: "" }] })}>
                    <Plus className="mr-1 h-4 w-4" /> Add question
                  </Button>
                </div>
                {form.faq.length === 0 ? (
                  <p className="border border-dashed border-rule px-4 py-4 text-center text-[15px] text-muted-foreground">No questions yet. Two or three real questions readers ask is plenty.</p>
                ) : (
                  <ol className="space-y-3">
                    {form.faq.map((f, i) => (
                      <li key={i} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-2 border-l-2 border-rule pl-3">
                        <span className="pt-2 font-display text-[17px] font-bold text-muted-foreground">{i + 1}</span>
                        <div className="space-y-1.5">
                          <Input value={f.q} placeholder="Question" aria-label={`Question ${i + 1}`} className="h-9 font-semibold" onChange={(e) => setForm({ ...form, faq: form.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
                          <Textarea rows={2} value={f.a} placeholder="Answer, using facts from the page only" aria-label={`Answer ${i + 1}`} className="text-[15px]" onChange={(e) => setForm({ ...form, faq: form.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
                        </div>
                        <button type="button" aria-label={`Remove question ${i + 1}`} onClick={() => setForm({ ...form, faq: form.faq.filter((_, j) => j !== i) })} className="inline-flex h-9 w-9 items-center justify-center text-muted-foreground hover:bg-paper-2 hover:text-brick">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </Block>

          <Block n="04" title="Indexing">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-6">
                <div>
                  <p className="text-[15px] font-semibold text-foreground">Hide from search engines</p>
                  <p className="text-[14.5px] text-muted-foreground">Adds noindex and removes the page from every sitemap. Visitors can still open it.</p>
                </div>
                <Switch checked={form.noindex} onCheckedChange={(v) => setForm({ ...form, noindex: v })} aria-label="Hide from search engines" />
              </div>
              <div>
                <FieldLabel htmlFor="seo-canonical" hint="only when this page duplicates another">
                  Canonical URL
                </FieldLabel>
                <Input id="seo-canonical" value={form.canonical} placeholder="https://…" onChange={(e) => setForm({ ...form, canonical: e.target.value })} className="h-10 font-mono text-[14.5px]" />
              </div>
              <div>
                <FieldLabel htmlFor="seo-og" hint="1200 × 630 works everywhere">
                  Social image URL
                </FieldLabel>
                <Input id="seo-og" value={form.ogImage} placeholder="https://…" onChange={(e) => setForm({ ...form, ogImage: e.target.value })} className="h-10 font-mono text-[14.5px]" />
              </div>
            </div>
          </Block>

          {data.queries.length > 0 && (
            <Block n="05" title="What people searched" aside={<span className="font-mono text-[13px] text-muted-foreground">Google, 28 days</span>}>
              <table className="w-full border-collapse text-[15px]">
                <thead>
                  <tr>
                    <th className={cn(TH, "!pl-0")}>Query</th>
                    <th className={`${TH} text-right`}>Clicks</th>
                    <th className={`${TH} text-right`}>Impr.</th>
                    <th className={`${TH} !pr-0 text-right`}>Pos.</th>
                  </tr>
                </thead>
                <tbody>
                  {data.queries.map((q) => (
                    <tr key={q.query}>
                      <td className={cn(TD, "!pl-0")}>{q.query}</td>
                      <td className={cn(TD, NUM, "font-semibold")}>{n(q.clicks)}</td>
                      <td className={cn(TD, NUM, "text-muted-foreground")}>{n(q.impressions)}</td>
                      <td className={cn(TD, NUM, "!pr-0", q.position > 10 && "text-brick")}>{q.position.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Block>
          )}

          {data.history.length > 0 && (
            <Block n={data.queries.length > 0 ? "06" : "05"} title="History">
              <ol className="relative space-y-4 border-l border-rule pl-5">
                {data.history.map((h, i) => (
                  <li key={h.id} className="relative">
                    <span aria-hidden className={cn("absolute -left-[1.6rem] top-1.5 h-2 w-2", i === 0 ? "bg-foreground" : "border border-muted-foreground bg-background")} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[15px] text-foreground">
                        <span className="first-letter:uppercase">{h.action.replace("SEO_", "").toLowerCase().replace(/_/g, " ")}</span>
                        <span className="font-mono text-[13px] text-muted-foreground">
                          {" "}
                          · {h.by} · {ago(h.at)}
                        </span>
                      </p>
                      <Button size="sm" variant="ghost" className="h-9" disabled={revert.isPending} onClick={() => revert.mutate({ logId: h.id })} title="Restore the state before this change">
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Revert
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            </Block>
          )}
        </div>

        {/* Right: live previews */}
        <aside className="space-y-6 lg:sticky lg:top-40 lg:self-start">
          <div>
            <SubHead aside="live">In Google</SubHead>
            <div className="border border-rule bg-white p-4 text-left dark:bg-paper-2" style={{ fontFamily: "arial, sans-serif" }}>
              <div className="flex items-center gap-2">
                <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f1f3f4] text-[12.5px] font-bold text-[#202124] dark:bg-paper-3 dark:text-foreground">C</span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-[14.5px] text-[#202124] dark:text-foreground">ChayanJobs</span>
                  <span className="block truncate text-[13px] text-[#4d5156] dark:text-muted-foreground">
                    {SITE}{crumbs.length ? ` › ${crumbs.join(" › ")}` : ""}
                  </span>
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[19px] leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{previewTitle}</p>
              <p className="mt-1 line-clamp-3 text-[15px] leading-snug text-[#4d5156] dark:text-muted-foreground">{previewDesc || "Google will pick text from the page."}</p>
            </div>
          </div>

          <div>
            <SubHead aside="quick answer">In an AI answer</SubHead>
            <div className="border border-rule bg-background p-4">
              {answer ? (
                <p className="text-[15px] leading-relaxed text-foreground">
                  {answer.length > 260 ? `${answer.slice(0, 259)}…` : answer}
                  <sup className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center bg-foreground px-1 font-mono text-[11.5px] text-background">1</sup>
                </p>
              ) : (
                <p className="text-[15px] text-muted-foreground">Write a quick answer to give AI engines a sentence worth quoting.</p>
              )}
              <p className="mt-3 border-t border-rule pt-2 font-mono text-[12.5px] text-muted-foreground">
                <span className="text-foreground">1</span> {SITE}{d.path}
              </p>
            </div>
          </div>

          <div>
            <SubHead aside="WhatsApp, X, Facebook">When shared</SubHead>
            <div className="overflow-hidden border border-rule bg-background">
              {form.ogImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.ogImage} alt="" className="aspect-[1.91/1] w-full object-cover" />
              ) : (
                <div className="flex aspect-[1.91/1] w-full items-end bg-foreground p-4">
                  <p className="line-clamp-3 font-display text-[18px] font-bold leading-tight text-background">{d.title}</p>
                </div>
              )}
              <div className="border-t border-rule px-3 py-2">
                <p className="font-mono text-[12px] uppercase text-muted-foreground">{SITE}</p>
                <p className="line-clamp-1 text-[15px] font-semibold text-foreground">{previewTitle}</p>
              </div>
            </div>
          </div>

          <AutopilotPanel type={type} id={id} />

          <div className="border-t-2 border-foreground pt-3">
            <Button variant="outline" size="sm" className="w-full" disabled={promote.isPending} onClick={() => promote.mutate({ entityType: type, entityId: id, feature: true, pin: false, days: 3 })}>
              <Megaphone className="mr-1.5 h-4 w-4" /> Feature on the homepage, 3 days
            </Button>
          </div>
        </aside>
      </div>

      {/* Save bar */}
      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t-2 border-foreground bg-background px-5 py-3 sm:px-7">
        <span className="font-mono text-[13.5px] text-muted-foreground" aria-live="polite">
          {dirty ? <span className="text-brick">● Unsaved changes</span> : data.overrides ? "Edits are live on the page" : "Showing the page's own values"}
        </span>
        <span className="flex gap-2">
          {data.overrides && (
            <Button variant="ghost" size="sm" disabled={reset.isPending} onClick={() => confirm("Remove every SEO edit on this page?") && reset.mutate(undefined)}>
              Clear all edits
            </Button>
          )}
          {dirty && (
            <Button variant="ghost" size="sm" onClick={() => setForm(initial)}>
              Discard
            </Button>
          )}
          <Button size="sm" onClick={submit} disabled={save.isPending || !dirty} title="Saves, rebuilds the page and notifies search engines">
            {save.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
            Save and publish
          </Button>
        </span>
      </div>
    </>
  )
}

export function PageEditor({ target, onClose }: { target: { type: string; id: string } | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: [...SEO_KEY, "page", target?.type, target?.id],
    queryFn: () => fetcher<DetailResponse>(`/api/admin/seo/pages/${target!.type}/${target!.id}`),
    enabled: !!target,
  })
  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-[1080px]">
        {q.isError ? (
          <div className="p-7">
            <SheetTitle className="sr-only">Page SEO</SheetTitle>
            <ErrorNote error={q.error} />
          </div>
        ) : !q.data || !target ? (
          <div className="space-y-4 p-7">
            <SheetTitle className="sr-only">Loading page SEO</SheetTitle>
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <div className="grid gap-6 pt-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <Skeleton className="h-[30rem]" />
              <Skeleton className="h-[30rem]" />
            </div>
          </div>
        ) : (
          // key resets the form when the saved data changes
          <Form key={`${target.type}:${target.id}:${q.data.history[0]?.id ?? "none"}`} data={q.data} type={target.type} id={target.id} />
        )}
      </SheetContent>
    </Sheet>
  )
}

/** What the autopilot has drafted or changed on this page, with a shortcut to queue it. */
function AutopilotPanel({ type, id }: { type: string; id: string }) {
  const q = useQuery({
    queryKey: [...SEO_KEY, "autopilot", "page", type, id],
    queryFn: () => fetcher<{ items: ProposalRow[] }>(`/api/admin/seo/agent/proposals?status=PENDING,BLOCKED,APPLIED,REJECTED,REVERTED,STALE&entity=${encodeURIComponent(`${type}:${id}`)}&limit=10`),
  })
  const queue = useSeoAction<{ items: { entityType: string; entityId: string }[]; agents: AgentId[] }, { queued: number }>("post", "/api/admin/seo/agent/tasks", (r) => (r.queued ? "Queued: drafts will wait in Autopilot → Review." : "Already queued, or no agent works on this type."))
  const items = q.data?.items ?? []
  const agents = AGENTS.filter((a) => a.types.includes(type as never) && a.id !== "body").map((a) => a.id)
  return (
    <div>
      <SubHead aside={items.length ? `${items.length}` : undefined}>
        <span className="inline-flex items-center gap-1.5">
          <Bot className="h-3.5 w-3.5" aria-hidden /> Autopilot
        </span>
      </SubHead>
      {items.length > 0 ? (
        <ul className="divide-y divide-rule border-b border-rule">
          {items.map((p) => (
            <li key={p.id}>
              <a href={`/admin/seo?tab=autopilot&ap=${p.status === "APPLIED" || p.status === "REVERTED" ? "history" : "inbox"}&status=${p.status}&open=${p.id}`} className="flex items-center justify-between gap-2 py-2 text-[14.5px] hover:text-brick">
                <span className="min-w-0 truncate">{AGENT_BY_ID[p.agent]?.label ?? p.agent}</span>
                <span className="shrink-0 font-mono text-[12.5px] text-muted-foreground">
                  {p.status.toLowerCase()} · {ago(p.createdAt)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-muted-foreground">{q.isLoading ? "Loading…" : "No agent has worked on this page yet."}</p>
      )}
      {agents.length > 0 && (
        <Button variant="outline" size="sm" className="mt-2 w-full" disabled={queue.isPending} onClick={() => queue.mutate({ items: [{ entityType: type, entityId: id }], agents })}>
          <Bot className="mr-1.5 h-4 w-4" /> Let the agents draft fixes
        </Button>
      )}
    </div>
  )
}
