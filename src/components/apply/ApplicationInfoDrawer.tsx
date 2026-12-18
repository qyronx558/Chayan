"use client"

import { cleanTitle } from "@/lib/card-helpers"
import { ArrowUpRight, Flag, Lock, ShieldCheck } from "lucide-react"
import {
 Sheet,
 SheetContent,
 SheetDescription,
 SheetHeader,
 SheetTitle,
} from "@/components/ui/sheet"
import type { ApplicationInfoRow, ApplicationType } from "@/components/apply/application-types"

interface ApplicationInfoDrawerProps {
 open: boolean
 onOpenChange: (open: boolean) => void
 type: ApplicationType
 title: string
 organization: string
 hostname: string
 officialUrl: string
 sourceLabel: string
 deadlineLabel?: string | null
 updatedLabel?: string | null
 infoRows: ApplicationInfoRow[]
 onReport: () => void
 /** Overrides the default apply-flow explainer (used by document viewers). */
 aboutCopy?: string
 /** Overrides the footer CTA label (used by document viewers). */
 ctaLabel?: string
 /** When set (PDF mode), footer CTA downloads from ChayanJobs origin. */
 downloadUrl?: string | null
 downloadFilename?: string
 onDownload?: () => void
 onApply?: () => void
}

/**
 * Overlay drawer - floats above the iframe, never resizes it.
 * Desktop 320–400px, mobile 85–95vw. ESC closes (Radix default).
 */
export function ApplicationInfoDrawer({
 open,
 onOpenChange,
 title,
 organization,
 hostname,
 officialUrl,
 sourceLabel,
 deadlineLabel,
 updatedLabel,
 infoRows,
 onReport,
 aboutCopy,
 ctaLabel = "Apply now",
 downloadUrl,
 downloadFilename,
 onDownload,
 onApply,
}: ApplicationInfoDrawerProps) {
 return (
  <Sheet open={open} onOpenChange={onOpenChange}>
   <SheetContent
    side="right"
    className="cj-home cj-soft flex w-[90vw] flex-col border-[var(--cj-border)] p-0 sm:w-[400px] sm:max-w-[400px]"
    aria-label="Job information"
   >
    <SheetHeader className="border-b border-[var(--cj-border)] px-5 pb-4 pt-5 text-left">
     <SheetTitle className="pr-8 text-lg font-bold leading-snug tracking-[-0.015em]">{cleanTitle(title)}</SheetTitle>
     <SheetDescription className="text-sm">{organization}</SheetDescription>
     <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <span className="cj-badge cj-badge-good gap-1">
       <ShieldCheck className="h-3 w-3" aria-hidden="true" />
       Verified link
      </span>
      <span className="cj-badge gap-1">
       <Lock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
       {hostname}
      </span>
     </div>
    </SheetHeader>

    <div className="flex-1 overflow-y-auto px-5 py-4">
     <dl className="space-y-3">
      {infoRows.map((row) => (
       <div key={row.label} className="flex items-start justify-between gap-3 text-sm">
        <dt className="shrink-0 text-muted-foreground">{row.label}</dt>
        <dd className="min-w-0 break-words text-right font-medium text-foreground">{row.value}</dd>
       </div>
      ))}
      {deadlineLabel ? (
       <div className="flex items-start justify-between gap-3 text-sm">
        <dt className="shrink-0 text-muted-foreground">Last date</dt>
        <dd className="text-right font-semibold text-foreground">
         {deadlineLabel}
        </dd>
       </div>
      ) : null}
     </dl>

     <div className="mt-5 rounded-[14px] bg-[var(--cj-surface-2)] px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
      <p>
       {aboutCopy ??
        `You apply on the ${sourceLabel.toLowerCase()} (${hostname}). ChayanJobs only opens the verified official page for you.`}
      </p>
      {updatedLabel ? <p className="mt-1 text-muted-foreground">Last checked {updatedLabel}</p> : null}
     </div>
    </div>

    <div className="space-y-2 border-t border-[var(--cj-border)] px-5 pb-[max(env(safe-area-inset-bottom),1rem)] pt-4">
     {downloadUrl ? (
      <a
       href={downloadUrl}
       download={downloadFilename || "document.pdf"}
       onClick={onDownload}
       className="cj-btn cj-btn-primary w-full"
      >
       {ctaLabel}
       <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </a>
     ) : (
      <a
       href={officialUrl}
       target="_blank"
       rel="noopener noreferrer"
       onClick={onApply}
       className="cj-btn cj-btn-primary w-full"
      >
       {ctaLabel}
       <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </a>
     )}
     <button
      type="button"
      onClick={onReport}
      className="cj-link min-h-11 w-full justify-center !text-[13px] text-muted-foreground"
     >
      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
      Report broken link
     </button>
    </div>
   </SheetContent>
  </Sheet>
 )
}
