"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle2, Flag, Mail } from "lucide-react"
import { cn, formatCompact, formatDate } from "@/lib/utils"
import type { Deadline } from "@/lib/job-insights"
import { AdSlot } from "@/components/ads/AdSlot"
import { toast } from "@/components/ui/toast"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { appliedOn } from "@/components/private/AppliedBadge"
import { EmployerMonitorButton } from "@/components/private/EmployerMonitorButton"
import { ROUND_ICON_BUTTON } from "@/components/private/job-list-utils"
import type { PrivateJobDetailData } from "@/components/private/PrivateJobDetailContent"
import { PrivateTracker } from "@/components/private/PrivateTracker"
import { TrustPanel } from "@/components/private/trust"
import { ShareRow } from "@/components/shared/ShareRow"
import { unmarkApplied, useAppliedAt } from "@/lib/private-jobs/applied-store"

interface Props {
  job: PrivateJobDetailData
  trustScore: number
  deadline: Deadline
  /** "Posted 3 days ago" */
  postedLabel: string | null
  onApplyClick: (kind: "APPLY" | "EMAIL") => void
}

/**
 * Right rail, in the order a job seeker thinks: is it open, apply, keep track,
 * is it safe, share or report.
 */
export function PrivateApplyRail({ job, trustScore, deadline, postedLabel, onApplyClick }: Props) {
  const closed = deadline.state === "closed"
  const urgent = deadline.state === "urgent"
  const meta = [
    postedLabel,
    job.lastDate && !closed ? `Last date ${formatDate(job.lastDate)}` : null,
    (job.views ?? 0) > 0 ? `${formatCompact(job.views)} views` : null,
  ].filter(Boolean)

  return (
    <aside aria-label="Apply" className="space-y-5 lg:sticky lg:top-20 lg:self-start print:hidden">
      <div className="cj-card space-y-4 p-5">
        <div>
          <p className={cn("text-lg font-bold tracking-[-0.015em]", closed ? "text-muted-foreground" : urgent ? "text-brick" : "text-foreground")}>{deadline.label}</p>
          <p className="cj-small mt-0.5 text-muted-foreground">{meta.join(" · ")}</p>
        </div>

        <AppliedNote privateJobId={job.id} />

        {!closed && (job.applicationUrl || job.applicationEmail) ? (
          <div className="space-y-2">
            {job.applicationUrl && (
              <Link href={`/private-jobs/${job.slug}/apply`} target="_blank" rel="noopener noreferrer" onClick={() => onApplyClick("APPLY")} className="cj-btn cj-btn-primary w-full">
                Apply now <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
            {job.applicationEmail && (
              <a href={`mailto:${job.applicationEmail}`} onClick={() => onApplyClick("EMAIL")} className={cn("cj-btn w-full", job.applicationUrl ? "cj-btn-outline" : "cj-btn-primary")}>
                <Mail className="h-4 w-4" aria-hidden /> Apply by email
              </a>
            )}
          </div>
        ) : null}

        {/* Phones and tablets have these at the top of the page. */}
        <div className="flex items-center gap-2 max-lg:hidden">
          <PrivateTracker privateJobId={job.id} className="flex-1" />
          <BookmarkButton privateJobId={job.id} className={ROUND_ICON_BUTTON} />
        </div>
        <EmployerMonitorButton privateJobId={job.id} />
      </div>

      <div id="trust" className="cj-card scroll-mt-44 p-5 lg:scroll-mt-20">
        <TrustPanel job={{ ...job, trustScore }} company={job.company.name} />
        <ReportJob privateJobId={job.id} />
      </div>

      <AdSlot position="side" />

      {/* ShareRow is shared with other detail pages; round its buttons here. */}
      <div className="cj-card px-5 py-3 [&_:is(a,button)]:h-11 [&_:is(a,button)]:w-11 [&_:is(a,button)]:rounded-full [&_:is(a,button)]:border-0">
        <ShareRow title={`${job.title} at ${job.company.name}`} />
      </div>
    </aside>
  )
}

function ReportJob({ privateJobId }: { privateJobId: string }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [details, setDetails] = useState("")
  const [error, setError] = useState("")
  const [sending, setSending] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (reason.trim().length < 4) {
      setError("Tell us what is wrong in a few words.")
      return
    }
    setError("")
    setSending(true)
    try {
      const res = await fetch(`/api/private-jobs/${privateJobId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, details }),
      })
      const json = await res.json()
      if (json.success) {
        toast("Report sent. Our team will review this job.", "success")
        setOpen(false)
        setReason("")
        setDetails("")
      } else setError(json.error || "The report was not sent. Try again.")
    } catch {
      setError("The report was not sent. Check your connection and try again.")
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mt-3 border-t border-[var(--cj-border)] pt-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="cj-link min-h-11 !text-[13px] text-muted-foreground">
        <Flag className="h-4 w-4" aria-hidden /> Report this job
      </button>
      {open && (
        <form onSubmit={submit} noValidate className="mt-2 space-y-3">
          <div>
            <label htmlFor="report-reason" className="mb-1 block text-sm font-semibold">What is wrong?</label>
            <input
              id="report-reason"
              value={reason}
              maxLength={120}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Asks for a registration fee"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "report-error" : undefined}
              className="cj-field"
            />
          </div>
          <div>
            <label htmlFor="report-details" className="mb-1 block text-sm font-semibold">Details (optional)</label>
            <textarea id="report-details" value={details} maxLength={2000} onChange={(e) => setDetails(e.target.value)} rows={3} className="cj-field" />
          </div>
          {error && <p id="report-error" role="alert" className="text-sm text-brick">{error}</p>}
          <button type="submit" disabled={sending} className="cj-btn cj-btn-outline disabled:opacity-60">
            {sending ? "Sending" : "Send report"}
          </button>
        </form>
      )}
    </div>
  )
}

/** "You applied on 12 Nov" with a way to undo a mistaken record. */
function AppliedNote({ privateJobId }: { privateJobId: string }) {
  const at = useAppliedAt(privateJobId)
  if (!at) return null
  return (
    <div className="flex items-start gap-2 rounded-[14px] bg-ap-good-soft px-3.5 py-3 text-sm text-foreground">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ap-good" aria-hidden />
      <p className="min-w-0">
        <span className="font-semibold">You applied on {appliedOn(at)}</span>
        <span className="block text-muted-foreground">
          Saved in{" "}
          <Link href="/private-applications" className="underline underline-offset-2">My applications</Link>.{" "}
          <button type="button" className="underline underline-offset-2" onClick={() => unmarkApplied(privateJobId)}>
            Didn&apos;t apply?
          </button>
        </span>
      </p>
    </div>
  )
}
