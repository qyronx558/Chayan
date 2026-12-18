"use client"

import { useEffect, useState } from "react"
import { ArrowUpRight, ChevronDown, ChevronUp, Download, Info, PanelTop, RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"

interface ApplicationFocusDockProps {
 officialUrl: string
 hostname: string
 /** Label for the primary action when there is no PDF, e.g. "Apply now". */
 applyLabel: string
 downloadUrl?: string | null
 downloadFilename?: string
 onDownload?: (e?: { preventDefault(): void }) => void
 onApply: () => void
 onInfo: () => void
 onReload: () => void
 onExitFocus: () => void
}

const KEY = "cj-focus-dock-compact"

/**
 * Bottom-right action dock for focus (full) mode. Keeps Apply / Download PDF
 * one tap away while the page uses the whole screen. "Compact view" collapses
 * it to a single round button.
 */
export function ApplicationFocusDock({
 officialUrl,
 hostname,
 applyLabel,
 downloadUrl,
 downloadFilename,
 onDownload,
 onApply,
 onInfo,
 onReload,
 onExitFocus,
}: ApplicationFocusDockProps) {
 const [compact, setCompact] = useState(false)

 useEffect(() => {
  try {
   // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved preference after hydration
   setCompact(window.localStorage.getItem(KEY) === "1")
  } catch {
   // ignore
  }
 }, [])

 const toggle = () =>
  setCompact((c) => {
   try {
    window.localStorage.setItem(KEY, c ? "0" : "1")
   } catch {
    // ignore
   }
   return !c
  })

 const primary = downloadUrl ? (
  <a
   href={downloadUrl}
   download={downloadFilename || "document.pdf"}
   onClick={onDownload}
   aria-label="Download PDF"
   className={cn(
    "cj-btn cj-btn-primary",
    compact && "!h-12 !w-12 !px-0 shadow-[0_12px_32px_-12px_rgb(30_25_20/0.5)]"
   )}
  >
   <Download className="h-5 w-5" />
   {!compact && "Download PDF"}
  </a>
 ) : (
  <a
   href={officialUrl}
   target="_blank"
   rel="noopener noreferrer"
   onClick={onApply}
   aria-label={`${applyLabel} on ${hostname}`}
   className={cn(
    "cj-btn cj-btn-primary",
    compact && "!h-12 !w-12 !px-0 shadow-[0_12px_32px_-12px_rgb(30_25_20/0.5)]"
   )}
  >
   <ArrowUpRight className="h-5 w-5" />
   {!compact && applyLabel}
  </a>
 )

 const mini =
  "cj-icon-btn !h-10 !w-10"

 return (
  <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 sm:right-6">
   <div className="pointer-events-auto flex flex-col items-end gap-2">
    {compact ? (
     <div className="flex items-center gap-2">
      {primary}
      <button type="button" onClick={toggle} aria-label="Expand actions" title="Expand actions" className="cj-icon-btn !h-10 !w-10 border border-[var(--cj-border-strong)] bg-background">
       <ChevronUp className="h-4 w-4" />
      </button>
     </div>
    ) : (
     <div className="flex items-center gap-0.5 rounded-full border border-[var(--cj-border-strong)] bg-background p-1.5 shadow-[0_16px_40px_-12px_rgb(30_25_20/0.4)]">
      {primary}
      <button type="button" onClick={onInfo} title="Details" aria-label="Details" className={mini}><Info className="h-4 w-4" /></button>
      <button type="button" onClick={onReload} title="Reload" aria-label="Reload" className={mini}><RefreshCw className="h-4 w-4" /></button>
      <button type="button" onClick={onExitFocus} title="Show toolbars (F)" aria-label="Show toolbars" className={mini}><PanelTop className="h-4 w-4" /></button>
      <button type="button" onClick={toggle} title="Compact view" aria-label="Compact view" className={mini}><ChevronDown className="h-4 w-4" /></button>
     </div>
    )}
    {!compact && (
     <p className="mr-2 rounded-full bg-background px-3 py-1 text-xs text-muted-foreground">
      Official source · {hostname}
     </p>
    )}
   </div>
  </div>
 )
}
