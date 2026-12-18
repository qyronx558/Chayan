"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Download, ExternalLink, Expand, Lock, Maximize2, Minimize2, RefreshCw, Search, X } from "lucide-react"
import { looksLikeUrl, normalizeExternalUrl, isSafeExternalUrl } from "@/lib/apply-room"
import { trackApplyEvent } from "@/lib/apply-analytics"
import type { ApplyAnalyticsPayload } from "@/components/apply/application-types"

interface BrowserAddressBarProps {
 currentUrl: string
 hostname: string
 loading: boolean
 analytics: ApplyAnalyticsPayload
 onNavigate: (url: string) => void
 onReload: () => void
 onShare: () => void
 onOpenInNewTab?: (url: string) => void
 focus?: boolean
 onToggleFocus?: () => void
 onFullscreen?: () => void
 backHref?: string
 backLabel?: string
 title?: string
 downloadUrl?: string | null
 downloadFilename?: string
 onDownload?: () => void
 openUrl?: string
 /** Back / Forward through the pages visited in this tab. */
 canGoBack?: boolean
 canGoForward?: boolean
 onBack?: () => void
 onForward?: () => void
}

/**
 * Clean omnibox: lock + hostname pill, one search/URL field, reload.
 * URLs stay inside the browser; plain text goes to ChayanJobs /search.
 * Never sends queries to Google - internal search only.
 */
export function BrowserAddressBar({
 currentUrl,
 hostname,
 loading,
 analytics,
 onNavigate,
 onReload,
 onOpenInNewTab,
 focus,
 onToggleFocus,
 onFullscreen,
 backHref,
 backLabel,
 title,
 downloadUrl,
 downloadFilename,
 onDownload,
 openUrl,
 canGoBack,
 canGoForward,
 onBack,
 onForward,
}: BrowserAddressBarProps) {
 const router = useRouter()
 const [value, setValue] = useState("")
 const [focused, setFocused] = useState(false)
 const [error, setError] = useState<string | null>(null)
 const inputRef = useRef<HTMLInputElement>(null)

 // Show full URL on focus (edit mode), hostname pill otherwise.
 useEffect(() => {
  /* eslint-disable react-hooks/set-state-in-effect -- clearing edit buffer on blur is intentional */
  if (!focused) setValue("")
  /* eslint-enable react-hooks/set-state-in-effect */
 }, [currentUrl, focused])

 const submit = (raw: string, newTab = false) => {
  const input = raw.trim()
  if (!input) return
  setError(null)

  // Dangerous schemes are rejected inline - never navigated.
  if (/^(javascript|data|vbscript|file|blob|mailto|tel|sms|ftp):/i.test(input)) {
   setError("This address can't be opened here.")
   return
  }

  if (looksLikeUrl(input)) {
   const normalized = normalizeExternalUrl(input)
   if (!normalized || !isSafeExternalUrl(normalized)) {
    setError("This address can't be opened here.")
    return
   }
   trackApplyEvent("browser_navigate", analytics)
   setValue("")
   inputRef.current?.blur()
   if (newTab && onOpenInNewTab) onOpenInNewTab(normalized)
   else onNavigate(normalized)
   return
  }

  // Plain text -> internal ChayanJobs search, stays on-site.
  trackApplyEvent("browser_navigate", analytics)
  setValue("")
  inputRef.current?.blur()
  router.push(`/search?q=${encodeURIComponent(input)}`)
 }

 const navBtn =
  "cj-icon-btn !h-9 !w-9 disabled:pointer-events-none disabled:opacity-35"

 return (
  <div className="w-full shrink-0 border-b border-[var(--cj-border)] bg-background px-2 py-1.5 sm:px-3">
   <div className="flex items-center gap-0.5 sm:gap-1.5">
    {/* Chrome order: Back, Forward, Reload, then the address field. */}
    {canGoBack || !backHref ? (
     <button type="button" onClick={onBack} disabled={!canGoBack} aria-label="Back" title="Back (Alt+Left)" className={navBtn}>
      <ArrowLeft className="h-4 w-4" />
     </button>
    ) : (
     // Nothing earlier in this tab: Back returns to the ChayanJobs page the visitor came from.
     <Link href={backHref} aria-label={`Back to ${backLabel ?? "previous page"}`} title={`Back to ${backLabel ?? "previous page"}`} className={navBtn}>
      <ArrowLeft className="h-4 w-4" />
     </Link>
    )}
    <button type="button" onClick={onForward} disabled={!canGoForward} aria-label="Forward" title="Forward (Alt+Right)" className={navBtn}>
     <ArrowRight className="h-4 w-4" />
    </button>
    <button type="button" onClick={onReload} aria-label="Reload page" title="Reload" className={navBtn}>
     <RefreshCw className="h-4 w-4" />
    </button>
    {focus && title ? (
     <span className="hidden max-w-[22%] shrink-0 truncate text-[13px] font-semibold text-foreground xl:inline" title={title}>{title}</span>
    ) : null}
    <span className="cj-badge !hidden !h-8 shrink-0 gap-1 sm:!inline-flex">
     <Lock className="h-3 w-3" aria-hidden="true" />
     {hostname}
    </span>

    <form
     className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-[var(--cj-border-strong)] bg-[var(--cj-surface)] px-3.5 py-0 transition-colors focus-within:border-foreground"
     onSubmit={(e) => { e.preventDefault(); submit(value) }}
     role="search"
    >
     <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
     <input
      ref={inputRef}
      value={focused ? value : value || ""}
      onChange={(e) => { setValue(e.target.value); setError(null) }}
      onFocus={() => { setFocused(true); setValue(currentUrl) }}
      onBlur={() => setFocused(false)}
      placeholder={focused ? "Search or paste URL" : "Search jobs or paste website URL"}
      aria-label="Search jobs or enter website address"
      enterKeyHint="go"
      autoComplete="off"
      spellCheck={false}
      className="h-9 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
     />
     {value ? (
      <button
       type="button"
       aria-label="Clear search"
       onClick={() => { setValue(""); setError(null); inputRef.current?.focus() }}
       className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
      >
       <X className="h-3.5 w-3.5" />
      </button>
     ) : null}
     {loading ? (
      <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-rule !border-t-foreground" aria-hidden="true" />
     ) : null}
    </form>

    {downloadUrl ? (
     <a href={downloadUrl} download={downloadFilename || "document.pdf"} onClick={onDownload} title="Download PDF" aria-label="Download PDF" className="cj-btn cj-btn-primary !h-9 shrink-0 !px-3.5 !text-[13px]">
      <Download className="h-3.5 w-3.5" /><span className="hidden sm:inline">Download</span>
     </a>
    ) : null}
    {openUrl ? (
     <a href={openUrl} target="_blank" rel="noopener noreferrer" title="Open original in a new tab" aria-label="Open original in a new tab" className="cj-icon-btn !h-9 !w-9">
      <ExternalLink className="h-4 w-4" />
     </a>
    ) : null}
    {onFullscreen ? (
     <button type="button" onClick={onFullscreen} title="Screen fullscreen" aria-label="Toggle screen fullscreen" className="cj-icon-btn !hidden !h-9 !w-9 sm:!inline-flex">
      <Expand className="h-4 w-4" />
     </button>
    ) : null}
    {onToggleFocus ? (
     <button type="button" onClick={onToggleFocus} title={focus ? "Show toolbars (F)" : "Focus mode: maximise page (F)"} aria-label="Toggle focus mode" aria-pressed={!!focus} className="cj-icon-btn !h-9 !w-9">
      {focus ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
     </button>
    ) : null}
   </div>
   {error ? (
    <p role="alert" className="mt-1 px-3 text-[13px] font-medium text-brick">{error}</p>
   ) : null}
  </div>
 )
}
