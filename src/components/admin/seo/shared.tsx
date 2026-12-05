"use client"

import type { ReactNode } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNow } from "date-fns"
import { ArrowUpRight } from "lucide-react"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import { toast } from "@/components/ui/toast"
import { SEO_ENTITY_LABEL, type SeoEntityType } from "@/lib/seo/types"

/**
 * The SEO desk's visual kit. Built on the site's Newsprint system: square corners,
 * hairline rules, Zilla Slab for headlines, Libre Franklin (font-mono) for figures,
 * ink for data and brick only for what needs attention. Every screen composes these.
 */

export const SEO_KEY = ["admin-seo"] as const

/** Sections of the desk (tabs). */
export type DeskTab = "overview" | "inventory" | "viral" | "ai" | "search" | "keywords" | "content" | "settings"

// ── Formatting ───────────────────────────────────────────────────────────────

export function ago(d: string | Date | null | undefined): string {
  if (!d) return "never"
  try {
    return formatDistanceToNow(new Date(d), { addSuffix: true })
  } catch {
    return "-"
  }
}

export const n = (v: number | null | undefined) => (v ?? 0).toLocaleString("en-IN")
export const pct = (v: number | null | undefined, digits = 0) => `${((v ?? 0) * 100).toFixed(digits)}%`
/** 1.2k / 3.4L style compact figures for tight cells. */
export const compact = (v: number | null | undefined) => new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(v ?? 0)

export function typeLabel(t: string): string {
  return SEO_ENTITY_LABEL[t as SeoEntityType] ?? t
}

// ── Issue vocabulary: rule ids → words an editor uses ────────────────────────

const ISSUE_LABEL: Record<string, string> = {
  title_missing: "Missing title",
  title_short: "Title too short",
  title_long: "Title too long",
  desc_missing: "Missing meta description",
  desc_short: "Description too short",
  desc_long: "Description too long",
  desc_auto: "Auto-written description",
  thin_content: "Thin content",
  low_word_count: "Low word count",
  slug_long: "Long URL",
  slug_format: "Untidy URL",
  keyword_not_in_title: "Keyword missing from title",
  keyword_not_in_desc: "Keyword missing from description",
  noindex: "Hidden from search",
  no_image: "No cover image",
  expired_indexed: "Closed but still indexed",
  stale: "Not updated recently",
  no_official_source: "No official source",
  orphan_chain: "Not linked to its job",
  duplicate_title: "Duplicate title",
  ai_no_direct_answer: "No direct answer",
  ai_no_faq: "No FAQ",
  ai_few_facts: "Few key facts",
  ai_no_dates: "No clear dates",
  ai_no_structure: "One block of text",
}

export function issueLabel(rule: string): string {
  if (ISSUE_LABEL[rule]) return ISSUE_LABEL[rule]
  if (rule.startsWith("schema_")) return `Rich result: no ${rule.slice(7).replace(/([A-Z])/g, " $1").toLowerCase()}`
  return rule.replace(/_/g, " ")
}

export const AREA_LABEL: Record<string, string> = { seo: "Search", ai: "AI answers", schema: "Rich results", freshness: "Freshness", eeat: "Trust" }

// ── Surfaces ─────────────────────────────────────────────────────────────────

/**
 * A desk section: heavy ink rule on top (a newspaper section head), title in the
 * display face, optional meta line and actions on the right.
 */
export function Section({
  title,
  description,
  actions,
  children,
  className,
  flush,
  id,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  /** Body without padding (tables that run edge to edge). */
  flush?: boolean
  id?: string
}) {
  return (
    <section id={id} className={cn("scroll-mt-28 border border-rule border-t-2 border-t-foreground bg-background", className)}>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pb-3 pt-3.5 sm:px-5">
        <div className="min-w-0">
          <h3 className="font-display text-[17px] font-semibold leading-snug text-foreground">{title}</h3>
          {description && <p className="mt-0.5 max-w-prose text-[13.5px] leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={flush ? "" : "px-4 pb-4 sm:px-5 sm:pb-5"}>{children}</div>
    </section>
  )
}

/** A labelled subsection inside a Section. */
export function SubHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-rule pb-1.5">
      <h4 className="font-mono text-[12.5px] font-semibold text-foreground">{children}</h4>
      {aside && <span className="font-mono text-[11.5px] text-muted-foreground">{aside}</span>}
    </div>
  )
}

// ── Figures ──────────────────────────────────────────────────────────────────

/** One headline number: label above, figure in the display face, a quiet note below. */
export function Figure({ label, value, note, alert, size = "md" }: { label: ReactNode; value: ReactNode; note?: ReactNode; alert?: boolean; size?: "md" | "lg" }) {
  return (
    <div className="min-w-0 bg-background px-4 py-3.5 sm:px-5">
      <p className="truncate font-mono text-[12px] text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-display font-semibold leading-none tabular-nums", size === "lg" ? "text-[40px]" : "text-[28px]", alert ? "text-brick" : "text-foreground")}>{value}</p>
      {note && <p className="mt-1.5 truncate font-mono text-[11.5px] text-muted-foreground">{note}</p>}
    </div>
  )
}

/** A row of Figures divided by hairlines, like a newspaper market index box. */
export function FigureStrip({ children, cols = 4, className }: { children: ReactNode; cols?: 2 | 3 | 4 | 5; className?: string }) {
  const grid = { 2: "grid-cols-2", 3: "grid-cols-2 sm:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4", 5: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" }[cols]
  // 1px gaps over a rule-coloured ground draw every divider at any breakpoint.
  return <div className={cn("grid gap-px border-y border-rule bg-rule", grid, className)}>{children}</div>
}

// ── Scores, severity, tags ───────────────────────────────────────────────────

export const scoreTone = (v: number) => (v >= 80 ? "good" : v >= 55 ? "fair" : "poor")

/** Score as figure + thin meter. Ink when healthy, brick when poor; the word is in the tooltip and for screen readers. */
export function Score({ value, label, wide }: { value: number; label?: string; wide?: boolean }) {
  const tone = scoreTone(value)
  return (
    <span className="inline-flex items-center gap-1.5 align-middle" title={`${label ?? "Score"} ${value}/100 · ${tone}`}>
      <span className={cn("w-[1.6rem] text-right font-mono text-[13px] font-semibold tabular-nums", tone === "poor" ? "text-brick" : "text-foreground")}>{value}</span>
      <span aria-hidden className={cn("relative h-[5px] bg-paper-3", wide ? "w-16" : "w-9")}>
        <span className={cn("absolute inset-y-0 left-0", tone === "poor" ? "bg-brick" : tone === "fair" ? "bg-muted-foreground" : "bg-foreground")} style={{ width: `${Math.max(3, Math.min(100, value))}%` }} />
      </span>
      <span className="sr-only">
        {label ?? "Score"} {value} out of 100, {tone}
      </span>
    </span>
  )
}

/** Severity as shape + word, never colour alone: ■ critical (brick), ◪ warning, ○ note. */
export function Severity({ s, compact: small }: { s: string; compact?: boolean }) {
  const label = s === "critical" ? "Critical" : s === "warning" ? "Warning" : "Note"
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 font-mono text-[11.5px] font-medium", s === "critical" ? "text-brick" : s === "warning" ? "text-foreground" : "text-muted-foreground")}>
      <span
        aria-hidden
        className={cn(
          "inline-block h-2 w-2",
          s === "critical" && "bg-brick",
          s === "warning" && "border border-foreground bg-[linear-gradient(135deg,currentColor_50%,transparent_50%)]",
          s !== "critical" && s !== "warning" && "rounded-full border border-muted-foreground"
        )}
      />
      {small ? <span className="sr-only">{label}</span> : label}
    </span>
  )
}

/** Small outlined label (status words: edited, noindex, competitor…). */
export function Tag({ children, tone = "plain", className, title }: { children: ReactNode; tone?: "plain" | "accent" | "solid"; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-5 shrink-0 items-center whitespace-nowrap border px-1.5 font-mono text-[11px] font-medium leading-none",
        tone === "plain" && "border-rule text-muted-foreground",
        tone === "accent" && "border-brick text-brick",
        tone === "solid" && "border-foreground bg-foreground text-background",
        className
      )}
    >
      {children}
    </span>
  )
}

/** On/off mark for setup lists: filled ink square = on, hollow = off. */
export function StatusMark({ on, label }: { on: boolean; label?: string }) {
  return <span aria-label={label ?? (on ? "on" : "off")} className={cn("inline-block h-2.5 w-2.5 shrink-0", on ? "bg-foreground" : "border border-muted-foreground")} />
}

/** Breathing brick dot for live data. Static under reduced motion. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex h-2 w-2", className)} aria-hidden>
      <span className="absolute inset-0 rounded-full bg-brick opacity-60 motion-safe:animate-ping" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-brick" />
    </span>
  )
}

// ── Controls ─────────────────────────────────────────────────────────────────

/** Segmented control for small option sets (time windows, ranges). */
export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-9 border border-foreground">
      {options.map((o, i) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "px-3 font-mono text-[12.5px] font-medium tabular-nums transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]",
              i > 0 && "border-l border-foreground",
              active ? "bg-foreground text-background" : "text-foreground hover:bg-paper-2"
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export const selectCls =
  "h-9 border border-rule bg-background pl-2.5 pr-7 font-mono text-[12.5px] text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-focus)]"

// ── Lists & charts in type ───────────────────────────────────────────────────

/** Horizontal bar list: label, figure, and a hairline bar scaled to the largest value. */
export function BarList<T>({
  items,
  value,
  label,
  note,
  onSelect,
  accent,
  format = n,
  max: maxProp,
}: {
  items: T[]
  value: (x: T) => number
  label: (x: T) => ReactNode
  note?: (x: T) => ReactNode
  onSelect?: (x: T) => void
  accent?: (x: T) => boolean
  format?: (v: number) => string
  max?: number
}) {
  const max = maxProp ?? Math.max(1, ...items.map(value))
  return (
    <ul className="divide-y divide-rule">
      {items.map((x, i) => {
        const v = value(x)
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[14px] text-foreground">{label(x)}</span>
              <span className="shrink-0 font-mono text-[12.5px] font-semibold tabular-nums text-foreground">{format(v)}</span>
            </span>
            {note && <span className="mt-0.5 block truncate font-mono text-[11.5px] text-muted-foreground">{note(x)}</span>}
            <span aria-hidden className="mt-1.5 block h-[3px] bg-paper-2">
              <span className={cn("block h-full", accent?.(x) ? "bg-brick" : "bg-foreground/75")} style={{ width: `${Math.max(1.5, (v / max) * 100)}%` }} />
            </span>
          </>
        )
        return (
          <li key={i}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(x)} className="group block w-full px-1 py-2 text-left transition-colors hover:bg-paper-2/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]">
                {body}
              </button>
            ) : (
              <div className="px-1 py-2">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export interface StackPart {
  key: string
  label: string
  value: number
  /** CSS colour; defaults to the fixed data ink for the key. */
  color?: string
}

export const DATA_INK: Record<string, string> = {
  search: "var(--data-1)",
  ai: "var(--data-2)",
  social: "var(--data-3)",
  direct: "var(--data-4)",
  other: "var(--data-rest)",
}

/** 100% bar with 2px paper gaps and a direct-labelled legend (identity never by colour alone). */
export function StackBar({ parts, height = 12, legend = true }: { parts: StackPart[]; height?: number; legend?: boolean }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (!total) return <p className="font-mono text-[12px] text-muted-foreground">No visits recorded yet.</p>
  const shown = parts.filter((p) => p.value > 0)
  return (
    <div>
      <div className="flex w-full gap-[2px]" style={{ height }} role="img" aria-label={shown.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(", ")}>
        {shown.map((p) => (
          <span key={p.key} title={`${p.label}: ${n(p.value)} (${Math.round((p.value / total) * 100)}%)`} style={{ flexGrow: p.value, background: p.color ?? DATA_INK[p.key] ?? DATA_INK.other }} className="min-w-[3px]" />
        ))}
      </div>
      {legend && (
        <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5">
          {parts.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground">
              <span aria-hidden className="h-2.5 w-2.5" style={{ background: p.color ?? DATA_INK[p.key] ?? DATA_INK.other }} />
              <span className="text-foreground">{p.label}</span>
              <span className="tabular-nums">
                {n(p.value)} · {Math.round((p.value / total) * 100)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Google position on a 1–20 track; page one shaded, the marker brick when off page one. */
export function PositionTrack({ position }: { position: number | null }) {
  if (!position) return <span className="font-mono text-[12px] text-muted-foreground">-</span>
  const p = Math.min(20, Math.max(1, position))
  const onPageOne = position <= 10
  return (
    <span className="inline-flex items-center gap-2" title={`Average position ${position.toFixed(1)}${onPageOne ? " (page one)" : ""}`}>
      <span className="w-8 text-right font-mono text-[12.5px] font-semibold tabular-nums">{position.toFixed(1)}</span>
      <span aria-hidden className="relative h-2 w-20 border-x border-rule">
        <span className="absolute inset-y-0 left-0 w-1/2 bg-paper-2" />
        <span className={cn("absolute top-1/2 h-2.5 w-[3px] -translate-y-1/2", onPageOne ? "bg-foreground" : "bg-brick")} style={{ left: `calc(${((p - 1) / 19) * 100}% - 1.5px)` }} />
      </span>
    </span>
  )
}

/** Numbered ranking (the "most read" box). */
export function RankList({ children }: { children: ReactNode }) {
  return <ol className="divide-y divide-rule [counter-reset:rank]">{children}</ol>
}

export function RankItem({ children, aside, onClick }: { children: ReactNode; aside?: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      <span aria-hidden className="w-6 shrink-0 font-display text-[20px] font-semibold leading-none text-muted-foreground tabular-nums before:content-[counter(rank)]" />
      <span className="min-w-0 flex-1">{children}</span>
      {aside && <span className="shrink-0">{aside}</span>}
    </>
  )
  return (
    <li className="[counter-increment:rank]">
      {onClick ? (
        <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-paper-2/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]">
          {inner}
        </button>
      ) : (
        <div className="flex items-center gap-3 px-1 py-2.5">{inner}</div>
      )}
    </li>
  )
}

// ── Tables ───────────────────────────────────────────────────────────────────

/** Ledger table cells: a heavy rule under the header, hairlines between rows, figures right-aligned in Franklin. */
export const TH = "h-9 whitespace-nowrap border-b border-foreground bg-background px-3 text-left align-bottom pb-2 font-mono text-[11.5px] font-medium text-muted-foreground first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5"
export const TD = "border-b border-rule px-3 py-2.5 align-middle first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5"
export const NUM = "text-right font-mono text-[12.5px] tabular-nums"

// ── States ───────────────────────────────────────────────────────────────────

/** Empty state: what this space is for, and the one thing to do about it. */
export function Empty({ children, title, action }: { children?: ReactNode; title?: string; action?: ReactNode }) {
  return (
    <div className="border border-dashed border-rule px-4 py-6 text-center">
      {title && <p className="font-display text-[15px] font-semibold text-foreground">{title}</p>}
      {children && <p className={cn("mx-auto max-w-md text-[13.5px] leading-relaxed text-muted-foreground", title && "mt-1")}>{children}</p>}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  )
}

export function ErrorNote({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Something went wrong"
  return (
    <div role="alert" className="border border-brick border-l-4 bg-background px-4 py-3">
      <p className="font-display text-[15px] font-semibold text-brick">This section could not load</p>
      <p className="mt-0.5 text-[13.5px] text-foreground">{message}</p>
    </div>
  )
}

/** Inline notice: brick rule on the left for attention, ink for information. */
export function Notice({ children, tone = "info", icon }: { children: ReactNode; tone?: "info" | "alert"; icon?: ReactNode }) {
  return (
    <div className={cn("flex items-start gap-2.5 border-l-[3px] bg-paper-2/70 px-3 py-2.5 text-[13.5px] leading-relaxed", tone === "alert" ? "border-brick" : "border-foreground")}>
      {icon && <span className={cn("mt-0.5 shrink-0", tone === "alert" ? "text-brick" : "text-foreground")}>{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

// ── Actions ──────────────────────────────────────────────────────────────────

/** Mutation that toasts, then invalidates every SEO query. */
export function useSeoAction<TBody = unknown, TRes = unknown>(method: "post" | "patch" | "delete", url: string | ((b: TBody) => string), success?: string | ((r: TRes) => string)) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: TBody) => {
      const u = typeof url === "function" ? url(body) : url
      return method === "delete" ? api.delete<TRes>(u) : api[method]<TRes>(u, body)
    },
    onSuccess: (r) => {
      const msg = typeof success === "function" ? success(r) : success
      if (msg) toast(msg, "success")
      qc.invalidateQueries({ queryKey: SEO_KEY })
    },
    onError: (e: Error) => toast(e.message, "destructive"),
  })
}

/** A site path, opened in a new tab. */
export function PathLink({ path, title, className }: { path: string; title?: string; className?: string }) {
  return (
    <a href={path} target="_blank" rel="noreferrer" className={cn("group inline-flex max-w-full items-center gap-1 truncate hover:text-brick", className)} title={path}>
      <span className="truncate">{title ?? path}</span>
      <ArrowUpRight aria-hidden className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
    </a>
  )
}
