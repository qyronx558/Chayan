"use client"

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react"
import { Slot } from "@radix-ui/react-slot"
import { ArrowUpRight, CalendarClock, Check, CircleAlert, Info, Link2, Lock, MessageSquareQuote, Minus, PenLine, TriangleAlert, Type, X, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { AGENT_BY_ID } from "@/lib/seo-agent/registry"
import type { AgentId, AgentMode, CheckStatus, Eligibility } from "@/lib/seo-agent/types"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * Autopilot kit, in the desk's Newsprint material (shared.tsx): paper and ink,
 * square corners, hairline rules, Zilla Slab headings, Libre Franklin for UI text
 * and figures, brick for attention. Status inks (good / warn / bad / info) come
 * from the desk's data inks and always travel with a word or an icon. Every
 * portal (dialog, sheet, menu, tooltip) carries the `ap` class for the same type.
 */

/** Put on every portal content (DialogContent, SheetContent, DropdownMenuContent…). */
export const AP_PORTAL = "ap border-2 border-foreground bg-background text-foreground shadow-[6px_6px_0_0_var(--color-rule)]"

// ── Buttons ───────────────────────────────────────────────────────────────────

type Variant = "default" | "secondary" | "outline" | "ghost" | "destructive" | "success" | "link"
type Size = "default" | "sm" | "lg" | "icon"

const VARIANT: Record<Variant, string> = {
  default: "border-2 border-foreground bg-foreground text-background hover:bg-ink-2 hover:border-ink-2",
  secondary: "border-2 border-foreground bg-background text-foreground hover:bg-paper-2",
  outline: "border border-rule-2 bg-background text-foreground hover:border-foreground hover:bg-paper-2",
  ghost: "text-foreground underline-offset-4 hover:bg-paper-2",
  destructive: "border-2 border-brick bg-brick text-brick-ink hover:brightness-110",
  success: "border-2 border-ap-good bg-ap-good text-background hover:brightness-110",
  link: "h-auto px-0 font-semibold text-foreground underline decoration-rule-2 underline-offset-4 hover:decoration-brick hover:text-brick",
}
const SIZE: Record<Size, string> = {
  default: "h-11 gap-2 px-5 text-[16px]",
  sm: "h-10 gap-1.5 px-4 text-[15px]",
  lg: "h-12 gap-2 px-6 text-[17px]",
  icon: "h-10 w-10",
}

export interface ApButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  asChild?: boolean
}

/** Same API as ui/button, drawn in the workspace style. */
export const Button = forwardRef<HTMLButtonElement, ApButtonProps>(({ className, variant = "default", size = "default", asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      ref={ref}
      className={cn(
        "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-display font-bold tracking-[0.005em] transition-[background-color,border-color,color,filter] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:pointer-events-none disabled:opacity-45 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
        VARIANT[variant],
        variant !== "link" && SIZE[size],
        className
      )}
      {...props}
    />
  )
})
Button.displayName = "ApButton"

// ── Layout ────────────────────────────────────────────────────────────────────

export const CARD = "border border-rule-2 bg-background"

export function Section({ title, description, actions, children, className, flush, icon }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean; icon?: ReactNode }) {
  return (
    <section className={cn(CARD, "overflow-hidden", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-t-[3px] border-foreground px-5 pb-4 pt-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          {icon && <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center border border-rule-2 text-foreground [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span>}
          <div className="min-w-0">
            <h3 className="font-display text-[21px] font-bold leading-tight text-foreground">{title}</h3>
            {description && <p className="mt-1 max-w-3xl text-[14.5px] leading-relaxed text-muted-foreground">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      <div className={cn(!flush && "px-5 pb-5 sm:px-6")}>{children}</div>
    </section>
  )
}

export function SubHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h4 className="text-[15px] font-bold uppercase tracking-[0.04em] text-foreground">{children}</h4>
      {aside !== undefined && <span className="text-[13.5px] font-semibold text-muted-foreground">{aside}</span>}
    </div>
  )
}

/** Stat tile: label, big number, note. */
export function Figure({ label, value, note, alert, icon }: { label: ReactNode; value: ReactNode; note?: ReactNode; alert?: boolean; icon?: ReactNode }) {
  return (
    <div className="min-w-0 bg-background px-5 py-5">
      <p className="flex items-center gap-2 text-[14px] font-semibold text-muted-foreground">
        {icon && <span className="text-foreground [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
        <span className="truncate">{label}</span>
      </p>
      <div className={cn("mt-2 font-display text-[34px] font-bold leading-none tabular-nums", alert ? "text-ap-bad" : "text-foreground")}>{value}</div>
      {note && <p className="mt-2 text-[13.5px] leading-snug text-muted-foreground">{note}</p>}
    </div>
  )
}

export function FigureStrip({ children, cols = 4, className }: { children: ReactNode; cols?: 2 | 3 | 4 | 5 | 6; className?: string }) {
  const grid = { 2: "grid-cols-2", 3: "grid-cols-1 sm:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4", 5: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5", 6: "grid-cols-2 sm:grid-cols-3 xl:grid-cols-6" }[cols]
  return <div className={cn("grid gap-px overflow-hidden bg-rule", grid, className)}>{children}</div>
}

export function Tag({ children, tone = "plain", className, title }: { children: ReactNode; tone?: "plain" | "accent" | "solid"; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap border px-2.5 text-[13px] font-semibold",
        tone === "plain" && "border-rule-2 bg-background text-foreground",
        tone === "accent" && "border-foreground bg-paper-2 text-foreground",
        tone === "solid" && "border-foreground bg-foreground text-background",
        className
      )}
    >
      {children}
    </span>
  )
}

export function Notice({ children, tone = "info", icon }: { children: ReactNode; tone?: "info" | "alert" | "warn"; icon?: ReactNode }) {
  const Icon = tone === "alert" ? CircleAlert : tone === "warn" ? TriangleAlert : Info
  return (
    <div
      role={tone === "alert" ? "alert" : undefined}
      className={cn(
        "flex items-start gap-3 border-l-[3px] px-4 py-3 text-[15px] leading-relaxed",
        tone === "alert" && "border-brick bg-ap-bad-soft text-foreground",
        tone === "warn" && "border-ap-warn bg-ap-warn-soft text-foreground",
        tone === "info" && "border-foreground bg-paper-2/70 text-foreground"
      )}
    >
      <span className={cn("mt-0.5 shrink-0 [&_svg]:h-[18px] [&_svg]:w-[18px]", tone === "alert" ? "text-ap-bad" : tone === "warn" ? "text-ap-warn" : "text-foreground")}>{icon ?? <Icon />}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function Empty({ children, title, action, icon }: { children?: ReactNode; title?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center border border-dashed border-rule-2 bg-paper-2/50 px-6 py-12 text-center">
      {icon && <span className="mb-3 inline-flex h-12 w-12 items-center justify-center border border-rule-2 text-foreground [&_svg]:h-6 [&_svg]:w-6">{icon}</span>}
      {title && <p className="font-display text-[19px] font-bold text-foreground">{title}</p>}
      {children && <p className="mt-1.5 max-w-md text-[14.5px] leading-relaxed text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorNote({ error }: { error: unknown }) {
  return <Notice tone="alert">{error instanceof Error ? error.message : "Something went wrong. Try again."}</Notice>
}

/** Segmented control: a pill track with the active option raised. */
export function Segmented<T extends string | number>({ value, options, onChange, label, size = "md" }: { value: T; options: { value: T; label: ReactNode; count?: number }[]; onChange: (v: T) => void; label: string; size?: "sm" | "md" }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex border border-rule-2 bg-background">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap font-semibold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]",
              size === "sm" ? "h-8 px-3 text-[13.5px]" : "h-9 px-3.5 text-[14.5px]",
              active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-paper-2 hover:text-foreground"
            )}
          >
            {o.label}
            {o.count !== undefined && <span className={cn(" px-1.5 text-[12px] tabular-nums", active ? "bg-background text-foreground" : "bg-paper-2")}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export const TH = "h-11 whitespace-nowrap border-b-2 border-foreground bg-background px-4 pb-2 text-left align-bottom text-[13.5px] font-bold text-muted-foreground first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6"
export const TD = "border-b border-rule px-4 py-3.5 align-middle text-[14.5px] first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6"
export const NUM = "text-right text-[14.5px] font-semibold tabular-nums"
export const selectCls =
  "h-10 border border-rule-2 bg-background px-3 text-[14.5px] font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]"
export const inputCls = "h-10 border-rule-2 bg-background text-[15px] focus-visible:ring-2 focus-visible:ring-ap-accent focus-visible:ring-offset-0"

export function PathLink({ path, title, className }: { path: string; title?: string; className?: string }) {
  return (
    <a href={path} target="_blank" rel="noreferrer" className={cn("group inline-flex max-w-full items-center gap-1 truncate text-muted-foreground hover:text-brick", className)} title={path}>
      <span className="truncate">{title ?? path}</span>
      <ArrowUpRight aria-hidden className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
    </a>
  )
}

/** Score 0-100 as a ring-less pill: colour plus the number (good ≥ 80, fair ≥ 55, poor). */
export function Score({ value, label }: { value: number; label?: string }) {
  const tone = value >= 80 ? "good" : value >= 55 ? "warn" : "bad"
  return (
    <span className={cn("inline-flex h-7 items-center gap-1 px-2 text-[13.5px] font-bold tabular-nums", tone === "good" && "bg-ap-good-soft text-ap-good", tone === "warn" && "bg-ap-warn-soft text-ap-warn", tone === "bad" && "bg-ap-bad-soft text-ap-bad")} title={`${label ?? "Score"} ${value}/100`}>
      {label && <span className="text-[11.5px] font-semibold opacity-80">{label}</span>}
      {value}
    </span>
  )
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex h-2.5 w-2.5 shrink-0", className)} aria-hidden>
      <span className="absolute inset-0 bg-ap-good opacity-60 motion-safe:animate-ping" />
      <span className="relative h-full w-full bg-ap-good" />
    </span>
  )
}

// ── Agents ────────────────────────────────────────────────────────────────────

const ICONS: Record<string, LucideIcon> = { Type, MessageSquareQuote, Link2, CalendarClock, PenLine }

export function AgentIcon({ id, className }: { id: AgentId | string; className?: string }) {
  const Icon = ICONS[AGENT_BY_ID[id as AgentId]?.icon ?? "Type"] ?? Type
  return <Icon aria-hidden className={cn("h-4 w-4 shrink-0", className)} />
}

export function AgentBadge({ id, compact }: { id: AgentId | string; compact?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-foreground/80 bg-background text-foreground">
        <AgentIcon id={id} className="h-4 w-4" />
      </span>
      {!compact && <span className="truncate text-[14.5px] font-semibold text-foreground">{AGENT_BY_ID[id as AgentId]?.label ?? id}</span>}
    </span>
  )
}

// ── Status ────────────────────────────────────────────────────────────────────

type Tone = "good" | "warn" | "bad" | "info" | "accent" | "neutral"
const TONE: Record<Tone, string> = {
  good: "bg-ap-good-soft text-ap-good",
  warn: "bg-ap-warn-soft text-ap-warn",
  bad: "bg-ap-bad-soft text-ap-bad",
  info: "bg-ap-info-soft text-ap-info",
  accent: "bg-paper-2 text-foreground",
  neutral: "bg-background text-muted-foreground",
}
const DOT: Record<Tone, string> = { good: "bg-ap-good", warn: "bg-ap-warn", bad: "bg-ap-bad", info: "bg-ap-info", accent: "bg-foreground", neutral: "bg-muted-foreground" }

/** The one pill shape for every status: soft fill, a dot, a word. */
export function Pill({ tone, children, title, dot = true }: { tone: Tone; children: ReactNode; title?: string; dot?: boolean }) {
  return (
    <span title={title} className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap border border-current/30 px-2 text-[13px] font-bold", TONE[tone])}>
      {dot && <span aria-hidden className={cn("h-2 w-2", DOT[tone])} />}
      {children}
    </span>
  )
}

/** "62 → 81 ▲19": the score a change earns. Arrow and sign carry the meaning, colour supports it. */
export function DeltaChip({ before, after, label }: { before: number; after: number; label?: string }) {
  const d = after - before
  return (
    <span className="inline-flex items-center gap-1.5 text-[13.5px] tabular-nums" title={`${label ?? "Score"} ${before} → ${after}`}>
      {label && <span className="font-semibold text-muted-foreground">{label}</span>}
      <span className="font-semibold text-muted-foreground">{before}</span>
      <span aria-hidden className="text-muted-foreground">→</span>
      <span className="font-bold text-foreground">{after}</span>
      <span className={cn("inline-flex h-6 items-center px-1.5 text-[12.5px] font-bold", d > 0 ? "bg-ap-good-soft text-ap-good" : d < 0 ? "bg-ap-bad-soft text-ap-bad" : "bg-paper-2 text-muted-foreground")}>{d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${-d}` : "± 0"}</span>
    </span>
  )
}

export function RiskBadge({ risk }: { risk: "low" | "medium" | "high" | string }) {
  return risk === "high" ? (
    <Pill tone="bad" title="Changes body text: always reviewed by a person">High risk</Pill>
  ) : risk === "medium" ? (
    <Pill tone="warn" title="A check raised a warning, or the change hides a page">Needs a look</Pill>
  ) : (
    <Pill tone="good" title="Every check passed">Low risk</Pill>
  )
}

const STATUS: Record<string, [string, Tone]> = {
  PENDING: ["Awaiting review", "accent"],
  APPLIED: ["Live", "good"],
  REJECTED: ["Rejected", "neutral"],
  BLOCKED: ["Blocked", "bad"],
  STALE: ["Stale", "warn"],
  REVERTED: ["Reverted", "warn"],
  FAILED: ["Failed", "bad"],
  QUEUED: ["Queued", "neutral"],
  RUNNING: ["Running", "info"],
  BATCHED: ["In batch", "info"],
  PROPOSED: ["Proposed", "accent"],
  SKIPPED: ["Skipped", "neutral"],
}

export function StatusPill({ status, auto }: { status: string; auto?: boolean }) {
  const [word, tone] = STATUS[status] ?? [status.toLowerCase(), "neutral"]
  return (
    <Pill tone={tone}>
      {word}
      {auto && status === "APPLIED" && <span className="font-semibold opacity-75">· auto</span>}
    </Pill>
  )
}

export function OutcomeBadge({ label, measuring }: { label: string | null; measuring?: string | null }) {
  if (!label) return <Pill tone="info">{measuring ?? "Measuring…"}</Pill>
  const Icon = label === "improved" ? Check : label === "regressed" ? X : Minus
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 px-2.5 text-[13px] font-bold", label === "improved" ? TONE.good : label === "regressed" ? TONE.bad : TONE.neutral)}>
      <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
      {label === "improved" ? "Improved" : label === "regressed" ? "Lost traffic" : "No change"}
    </span>
  )
}

export function CheckMark({ status }: { status: CheckStatus }) {
  return (
    <span aria-label={status} className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center", status === "pass" && "bg-ap-good-soft text-ap-good", status === "warn" && "bg-ap-warn-soft text-ap-warn", status === "fail" && "bg-ap-bad-soft text-ap-bad")}>
      {status === "pass" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : status === "warn" ? <TriangleAlert className="h-3.5 w-3.5" strokeWidth={2.5} /> : <X className="h-3.5 w-3.5" strokeWidth={3} />}
    </span>
  )
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-6 min-w-6 items-center justify-center border border-rule border-b-2 bg-background px-1.5 font-sans text-[12px] font-bold text-muted-foreground", className)}>{children}</kbd>
}

// ── Charts ────────────────────────────────────────────────────────────────────

/** Area sparkline in the action colour. One series, so the label names it; hover shows each day. */
export function Sparkline({ values, labels, width = 120, height = 32, label }: { values: number[]; labels?: string[]; width?: number; height?: number; label: string }) {
  const max = Math.max(1, ...values)
  const step = values.length > 1 ? width / (values.length - 1) : width
  const pts = values.map((v, i) => [i * step, height - 3 - (v / max) * (height - 7)] as const)
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const area = `${line} L${width},${height} L0,${height} Z`
  const total = values.reduce((s, v) => s + v, 0)
  const gid = `sp-${label.replace(/\W/g, "")}`
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}: ${total} over ${values.length} days`} className="overflow-visible text-ap-accent">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.28} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - step / 2} y={0} width={Math.max(step, 4)} height={height} fill="transparent">
            <title>{`${labels?.[i] ?? `Day ${i + 1}`}: ${values[i]}`}</title>
          </rect>
          {i === pts.length - 1 && <circle cx={x} cy={y} r={3.5} fill="currentColor" stroke="var(--background)" strokeWidth={2} />}
        </g>
      ))}
    </svg>
  )
}

/** Radial meter (budget): accent until the warning share, then the bad colour. The number in the middle carries the meaning. */
export function RadialMeter({ value, max, size = 72, warnAt = 0.8, children, label, stroke = 7 }: { value: number; max: number; size?: number; warnAt?: number; children?: ReactNode; label: string; stroke?: number }) {
  const share = max > 0 ? Math.min(1, value / max) : 0
  const r = size / 2 - stroke / 2 - 1
  const c = 2 * Math.PI * r
  const hot = share >= warnAt
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${Math.round(share * 100)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-paper-3)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={hot ? "var(--ap-bad)" : "var(--ap-accent)"} strokeWidth={stroke} strokeLinecap="butt" strokeDasharray={`${Math.max(0.001, share * c)} ${c}`} className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-700" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children ?? <span className="text-[14px] font-bold tabular-nums">{Math.round(share * 100)}%</span>}</div>
    </div>
  )
}

export function EligibilityRing({ e }: { e: Eligibility }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex cursor-help items-center gap-2">
          <RadialMeter value={e.eligible ? 1 : e.progress} max={1} size={34} stroke={4} warnAt={2} label="Autopilot eligibility">
            {e.eligible ? <Check className="h-4 w-4 text-ap-good" strokeWidth={3} /> : <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
          </RadialMeter>
          <span className={cn("text-[13.5px] font-bold", e.eligible ? "text-ap-good" : "text-muted-foreground")}>{e.eligible ? "Earned" : `${Math.round(e.progress * 100)}%`}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className={cn(AP_PORTAL, "max-w-[300px] px-3.5 py-2.5 text-[14px]")}>
        {e.eligible ? (
          <p>
            Autopilot earned: {e.decided} reviewed, {Math.round(e.approvalRate * 100)}% approved, {e.improved} measured wins.
          </p>
        ) : (
          <>
            <p className="font-bold">Autopilot unlocks after:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {e.missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </>
        )}
      </TooltipContent>
    </Tooltip>
  )
}

// ── Controls ──────────────────────────────────────────────────────────────────

/** Off / Propose / Autopilot. Autopilot shows a lock until it is earned. */
export function ModeSwitch({ value, onChange, autopilotLocked, autopilotForbidden, disabled, label }: { value: AgentMode; onChange: (m: AgentMode) => void; autopilotLocked?: boolean; autopilotForbidden?: boolean; disabled?: boolean; label: string }) {
  const options: { v: AgentMode; label: string }[] = [
    { v: "off", label: "Off" },
    { v: "propose", label: "Propose" },
    { v: "autopilot", label: "Autopilot" },
  ]
  return (
    <div role="radiogroup" aria-label={label} className="grid w-full grid-cols-3 border border-rule-2 bg-background">
      {options.map((o) => {
        const active = o.v === value
        const locked = o.v === "autopilot" && (autopilotLocked || autopilotForbidden) && !active
        return (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled || locked}
            title={o.v === "autopilot" && autopilotForbidden ? "This agent always needs a human" : locked ? "Not earned yet: approve more of its proposals" : undefined}
            onClick={() => onChange(o.v)}
            className={cn(
              "inline-flex h-10 items-center justify-center gap-1.5 border-l border-rule first:border-l-0 text-[14.5px] font-bold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:cursor-not-allowed",
              active && o.v === "autopilot" && "bg-brick text-brick-ink",
              active && o.v === "propose" && "bg-foreground text-background",
              active && o.v === "off" && "bg-paper-3 text-foreground",
              !active && "text-muted-foreground hover:text-foreground disabled:opacity-60 disabled:hover:text-muted-foreground"
            )}
          >
            {locked && <Lock aria-hidden className="h-3.5 w-3.5" />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function FacetChip({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: ReactNode; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 border px-3.5 text-[14px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]",
        active ? "border-foreground bg-foreground text-background" : "border-rule-2 bg-background text-foreground hover:border-foreground hover:bg-paper-2"
      )}
    >
      {active && <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />}
      {children}
      {count !== undefined && <span className="tabular-nums opacity-75">{count}</span>}
    </button>
  )
}

/** Toggle switch with a visible on/off state in both themes. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:opacity-50",
        checked ? "border-2 border-foreground bg-foreground" : "border-2 border-rule-2 bg-paper-2"
      )}
    >
      <span className={cn("absolute h-[18px] w-[18px] transition-all motion-reduce:transition-none", checked ? "left-[22px] bg-background" : "left-[3px] bg-rule-2")} />
    </button>
  )
}

/** The master switch: two labelled halves. Off is brick when active, On is ink; the words carry the meaning. */
export function KillSwitch({ on, onToggle, disabled }: { on: boolean; onToggle: () => void; disabled?: boolean }) {
  const half = "inline-flex h-11 items-center gap-2 px-5 text-[16px] font-bold transition-colors"
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={on ? "Autopilot is on. Switch it off" : "Autopilot is off. Switch it on"}
      disabled={disabled}
      onClick={onToggle}
      className="inline-flex shrink-0 border-2 border-foreground font-display focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:opacity-50"
    >
      <span className={cn(half, !on ? "bg-brick text-brick-ink" : "bg-background text-muted-foreground hover:text-foreground")}>
        <span aria-hidden className={cn("h-2.5 w-2.5", !on ? "bg-brick-ink" : "border border-current")} />
        Off
      </span>
      <span className={cn(half, "border-l-2 border-foreground", on ? "bg-foreground text-background" : "bg-background text-muted-foreground hover:text-foreground")}>
        <span aria-hidden className={cn("h-2.5 w-2.5", on ? "bg-ap-good" : "border border-current")} />
        On
      </span>
    </button>
  )
}

/** 100% bar with 2px gaps and a labelled legend, so identity never rests on colour alone. */
export function StackBar({ parts, height = 10 }: { parts: { key: string; label: string; value: number; color: string }[]; height?: number }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (!total) return <p className="text-[14px] text-muted-foreground">Nothing measured yet.</p>
  const shown = parts.filter((p) => p.value > 0)
  return (
    <div>
      <div className="flex gap-[2px] overflow-hidden" style={{ height }}>
        {shown.map((p) => (
          <span key={p.key} style={{ flex: p.value, background: p.color }} title={`${p.label}: ${p.value}`} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2 text-[14px]">
            <span aria-hidden className="h-2.5 w-2.5" style={{ background: p.color }} />
            <span className="font-semibold text-foreground">{p.label}</span>
            <span className="tabular-nums text-muted-foreground">
              {p.value} · {Math.round((p.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
