"use client"

import type { ReactNode } from "react"
import { ArrowUpRight, Flag, ShieldCheck } from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import type { DocState } from "@/lib/doc-state"
import type { DocumentAction } from "@/lib/links/document-action"
import { AdSlot } from "@/components/ads/AdSlot"
import { DocumentFileButton } from "@/components/documents/DocumentFileButton"
import { ShareCard } from "@/components/shared/ShareCard"

interface Props {
  title: string
  department: string
  primary: DocumentAction | null
  /** Other things a candidate can do on the official site, such as raising an objection. */
  extraActions: { url: string; label: string }[]
  publishedAt?: string | null
  state: DocState
  /** Kind-specific buttons: tracker, follow, bookmark. */
  actions?: ReactNode
}

/** Right rail: is it out, open it, keep track, is it genuine, share. */
export function DocumentSideRail(p: Props) {
  const { state } = p

  return (
    <aside aria-label="Actions" className="space-y-5 print:hidden lg:sticky lg:top-20 lg:self-start">
      <div className="cj-card space-y-4 p-5">
        <div>
          <p className={cn("text-lg font-bold tracking-[-0.015em]", state.tone === "hot" ? "text-brick" : state.tone === "muted" ? "text-muted-foreground" : "text-foreground")}>{state.headline}</p>
          {state.sub && <p className="cj-small mt-0.5 text-muted-foreground">{state.sub}</p>}
          {state.progress !== null && (
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--cj-surface-2)]"
              role="progressbar"
              aria-valuenow={state.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Application window elapsed"
            >
              <div className={cn("h-full rounded-full", state.tone === "hot" ? "bg-brick" : "bg-foreground")} style={{ width: `${state.progress}%` }} />
            </div>
          )}
        </div>

        {p.primary ? (
          <DocumentFileButton downloadUrl={p.primary.url} viewerHref={p.primary.viewerHref} className="w-full">
            {p.primary.label}
          </DocumentFileButton>
        ) : (
          <p className="rounded-[14px] bg-[var(--cj-surface-2)] px-4 py-3 text-sm text-muted-foreground">
            {state.tone === "ok" ? "No PDF is attached yet." : state.pill === "Closed" ? "No file is attached." : "The file is not released yet."}
          </p>
        )}

        {p.extraActions.map((action) => (
          <a key={action.url} href={action.url} target="_blank" rel="noopener noreferrer" className="cj-btn cj-btn-outline w-full">
            {action.label} <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
        ))}

        {/* Phones and tablets have these at the top of the page. */}
        {p.actions && <div className="flex flex-wrap items-center gap-2 empty:hidden max-lg:hidden">{p.actions}</div>}
      </div>

      <div className="cj-card p-5 text-sm">
        <h2 className="cj-h3 flex items-center gap-2 text-foreground">
          <ShieldCheck className="h-5 w-5 shrink-0 text-ap-good" aria-hidden />
          Checked against the official source
        </h2>
        <dl className="mt-3 space-y-2">
          <div className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted-foreground">Department</dt>
            <dd className="min-w-0 text-right font-medium text-foreground">{p.department}</dd>
          </div>
          {p.publishedAt && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Published</dt>
              <dd className="font-medium tabular-nums text-foreground">{formatDate(p.publishedAt)}</dd>
            </div>
          )}
        </dl>
        <p className="cj-small mt-3 border-t border-[var(--cj-border)] pt-3 text-muted-foreground">
          Not a government website. Confirm dates and details on the official site before acting.
        </p>
        <button
          type="button"
          onClick={() => document.getElementById("discussion")?.scrollIntoView({ behavior: "smooth" })}
          className="cj-link mt-1 min-h-11 !text-[13px] text-muted-foreground"
        >
          <Flag className="h-4 w-4" aria-hidden /> Report an error
        </button>
      </div>

      <AdSlot position="side" />

      <ShareCard title={p.title} />
    </aside>
  )
}
