import Link from "next/link"
import { cn } from "@/lib/utils"

/** The brand mark: an answer box, ticked so the tick runs out past its corner. */
export function LogoMark({ className }: { className?: string }) {
 return (
  <svg viewBox="0 0 40 40" className={cn("h-9 w-9 shrink-0 overflow-visible", className)} aria-hidden>
   <rect x="3" y="9" width="27" height="27" rx="6" fill="none" stroke="var(--color-brick)" strokeWidth="3" />
   <path d="M9.5 22.5 L16 29 L36 4" fill="none" stroke="var(--color-brick)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
 )
}

export function LogoSmall({ className, href = "/" }: { className?: string; href?: string }) {
 return (
  <Link href={href} className={cn("flex items-center gap-1", className)} aria-label="ChayanJobs home">
   <LogoMark />
   <span className="font-[family-name:var(--font-outlier)] text-[1.25rem] font-bold leading-none tracking-[-0.02em] text-foreground">
    Chayan<span className="text-brick">Jobs</span>
   </span>
  </Link>
 )
}
