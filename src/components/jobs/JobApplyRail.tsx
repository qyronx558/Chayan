"use client"

import { useEffect, useState } from "react"
import { ArrowUpRight, FileText, Flag, ListChecks, ShieldCheck } from "lucide-react"
import { cn, formatCompact, formatDate } from "@/lib/utils"
import type { Deadline } from "@/lib/job-insights"
import type { ApplyAction } from "@/lib/links/apply-action"
import { AdSlot } from "@/components/ads/AdSlot"
import { ApplicationTracker } from "@/components/jobs/ApplicationTracker"
import { ApplyButton } from "@/components/jobs/ApplyButton"
import { BeforeYouApply } from "@/components/jobs/BeforeYouApply"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { ROUND_ICON_BUTTON } from "@/components/private/job-list-utils"
import { FollowButton } from "@/components/push/FollowButton"
import { ShareCard } from "@/components/shared/ShareCard"
import { SmartExternalLink } from "@/components/shared/SmartExternalLink"

interface Props {
  jobId: string
  slug: string
  title: string
  department: string
  officialNotification: string | null
  officialWebsite: string | null
  applyAction: ApplyAction | null
  deadline: Deadline
  lastDate: string | null
  updatedAt: string | null
  viewsTotal: number | null
}

function hostOf(website: string | null): string | null {
  if (!website) return null
  try {
    return new URL(website.startsWith("http") ? website : `https://${website}`).hostname.replace(/^www\./, "")
  } catch {
    return null
  }
}

/**
 * Right rail, in the order a candidate thinks: can I still apply, apply, read
 * the notice, keep track, is it genuine, share.
 */
export function JobApplyRail(p: Props) {
  const [trackCount, setTrackCount] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/applications/count?jobId=${p.jobId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && j && typeof j.count === "number") setTrackCount(j.count)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [p.jobId])

  const { deadline } = p
  const closed = deadline.state === "closed"
  const urgent = deadline.state === "urgent"
  const showProgress = deadline.progress !== null && !closed && deadline.state !== "upcoming"
  const officialHost = hostOf(p.officialWebsite)
  const meta = [
    p.lastDate ? `Last date ${formatDate(p.lastDate)}` : null,
    (p.viewsTotal ?? 0) > 0 ? `${formatCompact(p.viewsTotal)} views` : null,
    (trackCount ?? 0) > 0 ? `${formatCompact(trackCount)} tracking` : null,
  ].filter(Boolean)

  return (
    <aside aria-label="Apply" className="space-y-5 lg:sticky lg:top-20 lg:self-start print:hidden">
      <div className="cj-card space-y-4 p-5">
        <div>
          <p className={cn("text-lg font-bold tracking-[-0.015em]", closed ? "text-muted-foreground" : urgent ? "text-brick" : "text-foreground")}>{deadline.label}</p>
          {meta.length > 0 && <p className="cj-small mt-0.5 text-muted-foreground">{meta.join(" · ")}</p>}
          {showProgress && (
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--cj-surface-2)]"
              role="progressbar"
              aria-valuenow={deadline.progress ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Application window elapsed"
            >
              <div className={cn("h-full rounded-full", urgent ? "bg-brick" : "bg-foreground")} style={{ width: `${deadline.progress}%` }} />
            </div>
          )}
        </div>

        <div className="space-y-2">
          {p.applyAction && <ApplyButton action={p.applyAction} slug={p.slug} title={p.title} opensLabel={deadline.label} className="w-full" />}
          {p.officialNotification && (
            <SmartExternalLink href={p.officialNotification} linkTitle={`${p.title} - official notification`} className="cj-btn cj-btn-outline w-full">
              <FileText className="h-4 w-4" aria-hidden /> Official notification
            </SmartExternalLink>
          )}
          {!closed && (
            <BeforeYouApply>
              <button type="button" className="cj-btn cj-btn-outline w-full">
                <ListChecks className="h-4 w-4" aria-hidden /> Before you apply
              </button>
            </BeforeYouApply>
          )}
        </div>

        {/* Phones and tablets have these at the top of the page. */}
        <div className="flex flex-wrap items-center gap-2 max-lg:hidden">
          <FollowButton kind="job" id={p.jobId} title={p.title} path={`/apply/${p.slug}`} className="w-full" />
          <ApplicationTracker jobId={p.jobId} variant="pill" className="flex-1" />
          <BookmarkButton jobId={p.jobId} className={ROUND_ICON_BUTTON} />
        </div>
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
          {officialHost && (
            <div className="flex justify-between gap-4">
              <dt className="shrink-0 text-muted-foreground">Official site</dt>
              <dd className="min-w-0 font-medium text-foreground">
                <SmartExternalLink href={p.officialWebsite!} linkTitle={`${p.title} - official website`} className="flex items-center gap-1 underline underline-offset-4">
                  <span className="truncate">{officialHost}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </SmartExternalLink>
              </dd>
            </div>
          )}
          {p.updatedAt && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Updated</dt>
              <dd className="font-medium tabular-nums text-foreground">{formatDate(p.updatedAt)}</dd>
            </div>
          )}
        </dl>
        <p className="cj-small mt-3 border-t border-[var(--cj-border)] pt-3 text-muted-foreground">
          Not a government website. Confirm fees, dates and eligibility in the notification before paying.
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
