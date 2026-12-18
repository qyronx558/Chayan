"use client"

import { cleanTitle } from "@/lib/card-helpers"
import Link from "next/link"
import { ArrowLeft, CalendarClock, Lock, ShieldCheck } from "lucide-react"
import type { ApplicationType } from "@/components/apply/application-types"
import type { ReactNode } from "react"

interface ApplicationTopBarProps {
 type: ApplicationType
 title: string
 organization: string
 hostname: string
 deadlineLabel?: string | null
 sourceLabel: string
 backHref: string
 backLabel: string
 /** Rendered on the right side on mobile (the ⋮ menu trigger). */
 mobileMenu?: ReactNode
}

/**
 * Minimal 48–56px top bar for Application Mode.
 * Truncates long titles; carries trust signals only.
 */
export function ApplicationTopBar({
 title,
 organization,
 hostname,
 deadlineLabel,
 sourceLabel,
 backHref,
 backLabel,
 mobileMenu,
}: ApplicationTopBarProps) {
 return (
  <header className="flex h-12 w-full shrink-0 items-center gap-1.5 border-b border-[var(--cj-border)] bg-background px-2 sm:gap-2 sm:px-3 md:h-14">
   <Link
    href={backHref}
    aria-label={`Back to ${backLabel}`}
    title={backLabel}
    className="cj-icon-btn !h-10 !w-10"
   >
    <ArrowLeft className="h-5 w-5" />
   </Link>

   <div className="min-w-0 flex-1">
     <p className="truncate text-sm font-semibold leading-tight text-foreground">
      {cleanTitle(title)}
     </p>
     <p className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
     <span className="font-medium text-muted-foreground">{organization}</span>
     <span aria-hidden="true" className="mx-1 text-muted-foreground">
      ·
     </span>
     <span className="inline-flex items-center gap-0.5 align-middle text-ap-good">
      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
      {sourceLabel}
     </span>
     <span aria-hidden="true" className="mx-1 hidden text-muted-foreground sm:inline">
      ·
     </span>
     <span className="hidden items-center gap-0.5 sm:inline-flex">
      <Lock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
      {hostname}
     </span>
    </p>
   </div>

   {deadlineLabel ? (
    <span className="cj-badge !hidden shrink-0 gap-1.5 lg:!inline-flex">
     <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
     Last date {deadlineLabel}
    </span>
   ) : null}

   {mobileMenu ? <div className="shrink-0 md:hidden">{mobileMenu}</div> : null}
  </header>
 )
}
