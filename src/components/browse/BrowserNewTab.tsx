"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Briefcase, FileText, Search } from "lucide-react"
import { LogoMark } from "@/components/layout/LogoSmall"
import { isSafeExternalUrl, looksLikeUrl, normalizeExternalUrl } from "@/lib/apply-room"

interface BrowserNewTabProps {
 backHref: string
 backLabel: string
 onNavigate: (url: string) => void
}

/**
 * Chrome-like new-tab page inside ChayanJobs: logo, big search box,
 * quick links. URLs open in this tab; plain text goes to /search.
 */
export function BrowserNewTab({ backHref, backLabel, onNavigate }: BrowserNewTabProps) {
 const router = useRouter()
 const [value, setValue] = useState("")
 const [error, setError] = useState<string | null>(null)

 const submit = (raw: string) => {
  const input = raw.trim()
  if (!input) return
  setError(null)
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
   onNavigate(normalized)
   return
  }
  router.push(`/search?q=${encodeURIComponent(input)}`)
 }

 return (
  <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-background p-6 text-center">
   <LogoMark className="h-12 w-12" />
   <h2 className="cj-h2 mt-5 text-foreground">New tab</h2>
   <p className="mt-1 text-muted-foreground">
    Search jobs or open any official website without leaving ChayanJobs.
   </p>

   <form
    className="mt-5 flex w-full max-w-md items-center gap-2.5 rounded-full border border-[var(--cj-border-strong)] bg-[var(--cj-surface)] px-5 py-0.5 transition-colors focus-within:border-foreground"
    onSubmit={(e) => { e.preventDefault(); submit(value) }}
    role="search"
   >
    <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    <input
     value={value}
     onChange={(e) => { setValue(e.target.value); setError(null) }}
     placeholder="Search jobs or paste website URL"
     aria-label="Search jobs or enter website address"
     enterKeyHint="go"
     autoComplete="off"
     spellCheck={false}
     autoFocus
     className="h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
    />
   </form>
   {error ? (
    <p role="alert" className="mt-2 text-sm font-medium text-brick">{error}</p>
   ) : null}

   <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
    <Link
     href={backHref}
     className="cj-chip !h-10"
    >
     <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
    </Link>
    <Link
     href="/jobs"
     className="cj-chip !h-10"
    >
     <Briefcase className="h-3.5 w-3.5" /> Browse jobs
    </Link>
    <Link
     href="/search"
     className="cj-chip !h-10"
    >
     <FileText className="h-3.5 w-3.5" /> All updates
    </Link>
   </div>
  </div>
 )
}
