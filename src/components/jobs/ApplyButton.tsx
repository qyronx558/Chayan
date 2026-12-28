import Link from "next/link"
import { ArrowRight, ArrowUpRight, FileText, Mail, MapPin } from "lucide-react"
import { SmartExternalLink } from "@/components/shared/SmartExternalLink"
import type { ApplyAction } from "@/lib/links/apply-action"
import { cn } from "@/lib/utils"

interface Props {
  action: ApplyAction
  slug: string
  title: string
  /** "Opens 12 Dec 2026", shown while the form is not open yet. */
  opensLabel: string
  className?: string
}

const PRIMARY = "cj-btn cj-btn-primary"

/** The main button of a government job. Its label always names what it opens. */
export function ApplyButton({ action, slug, title, opensLabel, className }: Props) {
  switch (action.kind) {
    case "online":
      return (
        <Link prefetch={false} href={`/apply/${slug}/start`} target="_blank" rel="noopener noreferrer" className={cn(PRIMARY, className)}>
          Apply now <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      )
    case "opens-later":
      return <p className={cn("rounded-[14px] bg-[var(--cj-surface-2)] px-4 py-3 text-sm font-semibold text-foreground", className)}>Apply link: {opensLabel.replace(/^Opens /, "opens on ")}</p>
    case "form":
      return (
        <SmartExternalLink href={action.url} linkTitle={`${title} - application form`} className={cn(PRIMARY, className)}>
          <FileText className="h-4 w-4" aria-hidden /> Application form
        </SmartExternalLink>
      )
    case "email":
      return (
        <a href={`mailto:${action.email}?subject=${encodeURIComponent(`Application: ${title}`)}`} className={cn(PRIMARY, className)}>
          <Mail className="h-4 w-4" aria-hidden /> Apply by email
        </a>
      )
    case "walk-in":
      return (
        <a href="#how-to-apply" className={cn(PRIMARY, className)}>
          <MapPin className="h-4 w-4" aria-hidden /> Walk-in details
        </a>
      )
    case "website":
      return (
        <a href={action.url} target="_blank" rel="noopener noreferrer" className={cn("cj-btn cj-btn-outline", className)}>
          Official website <ArrowUpRight className="h-4 w-4" aria-hidden />
        </a>
      )
  }
}
