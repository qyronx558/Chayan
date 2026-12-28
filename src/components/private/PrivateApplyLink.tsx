import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { isGeneralCareersPage } from "@/lib/links/official-links"
import { cn } from "@/lib/utils"

interface Props {
  slug: string
  applicationUrl: string
  onOpen?: () => void
  className?: string
}

/** "Apply now" only when the link belongs to this one job; a page listing all jobs is named as such. */
export function PrivateApplyLink({ slug, applicationUrl, onOpen, className }: Props) {
  if (isGeneralCareersPage(applicationUrl)) {
    return (
      <a href={applicationUrl} target="_blank" rel="noopener noreferrer" onClick={onOpen} className={cn("cj-btn cj-btn-outline", className)}>
        Company careers page <ArrowUpRight className="h-4 w-4" aria-hidden />
      </a>
    )
  }
  return (
    <Link prefetch={false} href={`/private-jobs/${slug}/apply`} target="_blank" rel="noopener noreferrer" onClick={onOpen} className={cn("cj-btn cj-btn-primary", className)}>
      Apply now <ArrowRight className="h-4 w-4" aria-hidden />
    </Link>
  )
}
