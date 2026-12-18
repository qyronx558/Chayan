"use client"

import { AppWindow, ArrowUpRight, CheckCircle2, Download, Eye, Globe, Lock, RefreshCw, ShieldCheck } from "lucide-react"

interface ApplicationFallbackProps {
 organization: string
 hostname: string
 officialUrl: string
 sourceLabel: string
 headline?: string
 isPdf?: boolean
 /** The address does not exist any more (typo or retired domain). */
 notFound?: boolean
 /** Same-origin proxied URL (/api/proxy or /api/doc). Shown as "Preview inside" action. */
 previewUrl?: string | null
 /** Same-origin download URL (/api/doc?download=1). Shown for PDFs. */
 downloadUrl?: string | null
 downloadFilename?: string
 onReload: () => void
 onTryDirect?: () => void
 onTryPreview?: () => void
 onReport: () => void
 onOpenOfficial: () => void
 onDownload?: () => void
 /** Open the official form in a window over ChayanJobs (the page stays open here). */
 onOpenWindow?: () => void
 /** State of that window: open now, or closed again by the candidate. */
 windowState?: "idle" | "open" | "closed"
 /** Link to the candidate's applications list (private jobs). */
 applicationsHref?: string
}

/**
 * Stay-on-ChayanJobs interstitial when embedding is blocked.
 * Never auto-exits: user explicitly picks Preview / Retry / Download / Continue.
 */
export function ApplicationFallback({
 organization,
 hostname,
 officialUrl,
 sourceLabel,
 headline = "Official application website",
 isPdf,
 notFound,
 previewUrl,
 downloadUrl,
 downloadFilename,
 onReload,
 onTryDirect,
 onTryPreview,
 onReport,
 onOpenOfficial,
 onDownload,
 onOpenWindow,
 windowState = "idle",
 applicationsHref,
}: ApplicationFallbackProps) {
 const handoff = !!onOpenWindow && !notFound && !isPdf
 return (
  <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-background p-4 pb-28 md:pb-24">
   <div className="cj-card m-auto w-full max-w-md p-6 text-center sm:p-8">
    <span className="cj-tile h-14 w-14">
     <Globe className="h-6 w-6" aria-hidden="true" />
    </span>

    <h2 className="cj-h2 mt-4 text-foreground">
     {headline}
    </h2>
    <p className="mt-1.5 text-muted-foreground">
     {handoff
      ? windowState === "open"
       ? `The application is open in a secure window from ${hostname}. Fill it there and submit; this page stays here.`
       : windowState === "closed"
       ? "Welcome back. If you submitted the form, you're done. This job is saved in your applications."
       : `${hostname} only accepts applications on its own page. It opens in a secure window on top of ChayanJobs, and this job is saved to your applications.`
      : notFound
      ? `${hostname} could not be found. The official address may have changed; you can still try it in a new tab or report the link to us.`
      : previewUrl && onTryPreview
      ? `You're still on ChayanJobs. This website doesn't allow embedded viewing.${isPdf ? " Try the in-app preview or download below." : " Try the in-app preview below."}`
      : `You're still on ChayanJobs. ${hostname} can't be shown inside this page, so it opens in its own tab.`}
    </p>

    {handoff ? (
     <button
      type="button"
      onClick={onOpenWindow}
      className="cj-btn cj-btn-primary mt-5 !h-12 w-full"
     >
      <AppWindow className="h-5 w-5" aria-hidden="true" />
      {windowState === "open" ? "Show application window" : windowState === "closed" ? "Open the application again" : "Apply in secure window"}
     </button>
    ) : null}
    {handoff && windowState === "closed" && applicationsHref ? (
     <a href={applicationsHref} className="cj-btn cj-btn-outline mt-2.5 w-full">
      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
      View my applications
     </a>
    ) : null}

    {/* Primary: stay-inside actions */}
    {previewUrl && onTryPreview && !handoff ? (
     <button
      type="button"
      onClick={onTryPreview}
      className="cj-btn cj-btn-primary mt-5 !h-12 w-full"
     >
      <Eye className="h-5 w-5" aria-hidden="true" />
      Preview inside ChayanJobs
     </button>
    ) : null}

    {isPdf && downloadUrl ? (
     <a
      href={downloadUrl}
      download={downloadFilename || "document.pdf"}
      onClick={onDownload}
      className="cj-btn cj-btn-outline mt-2.5 w-full"
     >
      <Download className="h-5 w-5" aria-hidden="true" />
      Download PDF
     </a>
    ) : null}

    {/* Last resort: explicit exit */}
    <a
     href={officialUrl}
     target="_blank"
     rel="noopener noreferrer"
     onClick={onOpenOfficial}
     className={
      (previewUrl && onTryPreview) || handoff
       ? "cj-btn cj-btn-outline mt-2.5 w-full"
       : "cj-btn cj-btn-primary mt-5 !h-12 w-full"
     }
    >
     {handoff ? "Open in a new tab instead" : "Continue on official site"}
     <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
    </a>

    {notFound ? null : (
    <div className="mt-5 space-y-1.5 border-t border-[var(--cj-border)] pt-4 text-[13px] text-muted-foreground">
     <p className="flex items-center justify-center gap-1.5 font-semibold text-ap-good">
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      Verified destination
     </p>
     <p className="font-medium text-foreground">{organization}</p>
     <p className="cj-badge max-w-full gap-1">
      <Lock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
      {hostname}
     </p>
     <p className="text-muted-foreground">{sourceLabel}</p>
    </div>
    )}

    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5">
     <button type="button" onClick={onTryDirect ?? onReload} className="cj-link min-h-11 !text-[13px] text-muted-foreground">
      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      Try again here
     </button>
     <button type="button" onClick={onReport} className="cj-link min-h-11 !text-[13px] text-muted-foreground">
      Report broken link
     </button>
    </div>
   </div>
  </div>
 )
}
