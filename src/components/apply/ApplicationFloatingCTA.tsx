"use client"

import { useEffect, useState } from "react"
import { ArrowUpRight, Download, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"

interface ApplicationFloatingCTAProps {
 officialUrl: string
 hostname: string
 /** e.g. "Official Website" | "Official Application" */
 sublabel: string
 onApply: () => void
 /** Desktop floating card vs mobile bottom bar. */
 variant: "desktop" | "mobile"
 /** Main CTA text. Defaults to "Apply now". */
 title?: string
 /** When set (PDF mode), CTA downloads from ChayanJobs origin end-to-end. */
 downloadUrl?: string | null
 downloadFilename?: string
 onDownload?: () => void
}

/**
 * Always-visible CTA. Web mode: explicit "Continue" exit (last resort).
 * PDF mode: primary Download from ChayanJobs origin (no exit needed).
 */
export function ApplicationFloatingCTA({
 officialUrl,
 hostname,
 sublabel,
 onApply,
 variant,
 title = "Apply now",
 downloadUrl,
 downloadFilename,
 onDownload,
}: ApplicationFloatingCTAProps) {
 const [intro, setIntro] = useState(true)

 useEffect(() => {
  const t = window.setTimeout(() => setIntro(false), 550)
  return () => window.clearTimeout(t)
 }, [])

 const isDownload = Boolean(downloadUrl)

 if (variant === "mobile") {
  return (
   <div className="border-t border-[var(--cj-border)] bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
    {isDownload ? (
     <a
      href={downloadUrl as string}
      download={downloadFilename || "document.pdf"}
      onClick={onDownload}
      aria-label={`Download ${title} from ChayanJobs`}
      className={cn(
       "cj-btn cj-btn-primary !h-12 w-full !text-base",
       intro && "opacity-90"
      )}
     >
      {title}
      <Download className="h-5 w-5" aria-hidden="true" />
     </a>
    ) : (
     <a
      href={officialUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onApply}
      aria-label={`${title} on ${hostname}`}
      className={cn(
       "cj-btn cj-btn-primary !h-12 w-full !text-base",
       intro && "opacity-90"
      )}
     >
      {title}
      <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
     </a>
    )}
    <p className="mt-1.5 flex items-center justify-center gap-1 text-xs text-muted-foreground">
     <ShieldCheck className="h-3 w-3" aria-hidden="true" />
     {sublabel}, {hostname}
    </p>
   </div>
  )
 }

 if (isDownload) {
  return (
   <a
    href={downloadUrl as string}
    download={downloadFilename || "document.pdf"}
    onClick={onDownload}
    aria-label={`Download ${title} from ChayanJobs`}
    className={cn(
     "cj-btn-primary fixed bottom-5 right-5 z-40 hidden w-[220px] flex-col justify-center gap-0.5 rounded-full px-6 py-2.5 shadow-[0_12px_32px_-12px_rgb(30_25_20/0.5)] transition-colors md:flex",
     intro ? "opacity-90" : "opacity-100"
    )}
   >
    <span className="flex items-center justify-between text-[15px] font-semibold leading-tight">
     {title}
     <Download className="h-5 w-5" aria-hidden="true" />
    </span>
    <span className="text-xs font-normal leading-tight opacity-85">{sublabel}</span>
   </a>
  )
 }

 return (
  <a
   href={officialUrl}
   target="_blank"
   rel="noopener noreferrer"
   onClick={onApply}
   aria-label={`${title} on ${hostname}`}
   className={cn(
    "cj-btn-primary fixed bottom-5 right-5 z-40 hidden w-[220px] flex-col justify-center gap-0.5 rounded-full px-6 py-2.5 shadow-[0_12px_32px_-12px_rgb(30_25_20/0.5)] transition-colors md:flex",
    intro ? "opacity-90" : "opacity-100"
   )}
  >
   <span className="flex items-center justify-between text-[15px] font-semibold leading-tight">
    {title}
    <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
   </span>
   <span className="text-xs font-normal leading-tight opacity-85">{sublabel}</span>
  </a>
 )
}
