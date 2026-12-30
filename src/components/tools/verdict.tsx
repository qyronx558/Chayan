import type { ReactNode } from "react"
import { CheckCircle2, CircleAlert, ExternalLink, TriangleAlert, type LucideIcon } from "lucide-react"
import { formatDay } from "@/lib/tools/age"
import type { Finding, Verdict } from "@/lib/tools/person"
import { needsReview, type RuleSource } from "@/lib/tools/source"
import { cn } from "@/lib/utils"

const VERDICTS: Record<Verdict, { label: string; icon: LucideIcon; ink: string; soft: string }> = {
  fits: { label: "Fits", icon: CheckCircle2, ink: "text-ap-good", soft: "bg-ap-good-soft" },
  check: { label: "Check the notice", icon: TriangleAlert, ink: "text-ap-warn", soft: "bg-ap-warn-soft" },
  no: { label: "Does not fit", icon: CircleAlert, ink: "text-ap-bad", soft: "bg-ap-bad-soft" },
}

export function VerdictLabel({ verdict, children, className }: { verdict: Verdict; children?: ReactNode; className?: string }) {
  const { label, icon: Icon, ink, soft } = VERDICTS[verdict]
  return (
    <span className={cn("tool-pill", ink, soft, className)}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      {children ?? label}
    </span>
  )
}

export function FindingList({ findings }: { findings: Finding[] }) {
  return (
    <ul className="space-y-1.5 text-[0.9375rem] leading-snug text-foreground">
      {findings.map(({ verdict, reason }) => {
        const { icon: Icon, ink, label } = VERDICTS[verdict]
        return (
          <li key={reason} className="flex items-start gap-2">
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", ink)} aria-label={label} role="img" />
            <span className="min-w-0">{reason}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Where a rule comes from and when we read it. Says so when that reading is getting old. */
export function SourceNote({ source, today, className }: { source: RuleSource; today: string; className?: string }) {
  return (
    <p className={cn("text-[0.8125rem] leading-relaxed text-muted-foreground", className)}>
      Source:{" "}
      <a href={source.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-ap-info underline underline-offset-4">
        {source.label}
        <ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      . Checked on {formatDay(source.checkedOn)}.
      {today && needsReview(source, today) && <strong className="block text-ap-warn">A newer notice or order may be out. We are checking this again, so confirm it at the source.</strong>}
    </p>
  )
}
