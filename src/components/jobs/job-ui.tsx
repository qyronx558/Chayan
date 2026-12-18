"use client"

import type { ReactNode } from "react"
import { Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatRupees, type DateRow, type Deadline, type FeeBar } from "@/lib/job-insights"
import { RichTextView } from "@/components/shared/RichTextView"
import { JOB_PROSE } from "@/components/private/job-list-utils"
import type { JobFact } from "@/components/jobs/job-facts"

/* Small pieces shared by the government job list, its preview and the job page. */

/** Open, closing soon, opening later or closed: the one status a candidate needs first. */
export function JobStatusBadge({ deadline }: { deadline: Deadline }) {
  const { state, label } = deadline
  return (
    <span className={cn("cj-badge shrink-0", state === "urgent" && "cj-badge-urgent", (state === "open" || state === "none") && "cj-badge-good")}>
      {state === "closed" ? "Closed" : state === "none" ? "Open" : label}
    </span>
  )
}

export function FactGrid({ facts, className }: { facts: JobFact[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3", className)}>
      {facts.map((f) => (
        <div key={f.label} className="min-w-0">
          <dt className="cj-small text-muted-foreground">{f.label}</dt>
          <dd className={cn("mt-0.5 break-words font-semibold tabular-nums", f.urgent ? "text-brick" : "text-foreground")}>{f.value}</dd>
          {f.note && <dd className={cn("cj-small", f.urgent ? "text-brick" : "text-muted-foreground")}>{f.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** Label beside its text (above it on phones). */
export function DetailList({ rows }: { rows: { label: string; html: string }[] }) {
  return (
    <dl>
      {rows.map((r) => (
        <div
          key={r.label}
          className="grid gap-1 border-b border-[var(--cj-border)] py-4 first:pt-0 last:border-b-0 last:pb-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6"
        >
          <dt className="text-sm text-muted-foreground">{r.label}</dt>
          <dd className={cn("min-w-0 text-foreground", JOB_PROSE)}>
            <RichTextView html={r.html} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Dates in order. Passed ones are ticked, the closing date stands out. */
export function DateList({ rows, nowMs }: { rows: DateRow[]; nowMs: number }) {
  return (
    <ol>
      {rows.map((r) => {
        const passed = r.ms !== null && r.ms < nowMs
        const closing = r.key && !passed
        return (
          <li key={r.label} className="flex items-center gap-3 border-b border-[var(--cj-border)] py-3 first:pt-0 last:border-b-0 last:pb-0">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden>
              {passed ? <Check className="h-4 w-4 text-ap-good" /> : <span className={cn("h-2 w-2 rounded-full", closing ? "bg-brick" : "bg-[var(--cj-border-strong)]")} />}
            </span>
            <span className={cn("min-w-0 flex-1", passed && "text-muted-foreground")}>
              {r.label}
              {passed && <span className="sr-only"> (passed)</span>}
            </span>
            <span className={cn("max-w-[55%] text-right font-semibold tabular-nums", closing ? "text-brick" : passed ? "text-muted-foreground" : "text-foreground")}>{r.value}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function FeeList({ bars }: { bars: FeeBar[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {bars.map((b) => (
        <div key={b.label} className="rounded-[14px] border border-[var(--cj-border)] px-4 py-3">
          <dt className="cj-small text-muted-foreground">{b.label}</dt>
          <dd className={cn("mt-0.5 text-lg font-bold tabular-nums", b.amount === 0 ? "text-ap-good" : "text-foreground")}>{formatRupees(b.amount)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One line of a checklist the candidate ticks off. */
export function CheckRow({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={checked} onClick={onToggle} className="cj-row -mx-3 flex min-h-11 w-[calc(100%+1.5rem)] items-start gap-3 px-3 py-2.5 text-left">
      <span
        aria-hidden
        className={cn(
          "cj-check mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors",
          checked ? "border-ap-good bg-ap-good text-background" : "border-muted-foreground"
        )}
      >
        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
      <span className={cn("min-w-0 break-words", checked ? "text-muted-foreground" : "text-foreground")}>{children}</span>
    </button>
  )
}
