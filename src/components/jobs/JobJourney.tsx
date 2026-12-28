import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import type { JourneyStage } from "@/lib/doc-journey"

const CELL = "flex h-full min-h-12 items-center gap-3 rounded-[14px] border px-3.5 py-2.5 sm:flex-col sm:items-start sm:gap-0 sm:py-3.5"

/** Where this recruitment stands. Every stage that is out is one tap away. */
export function JobJourney({ stages }: { stages: JourneyStage[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-5">
      {stages.map((s) => {
        const released = Boolean(s.href)
        const body = (
          <>
            <span
              aria-hidden
              className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border", released ? "border-ap-good bg-ap-good text-background" : "border-dashed border-[var(--cj-border-strong)]")}
            >
              {released && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </span>
            <span className="min-w-0 max-sm:flex max-sm:flex-1 max-sm:items-center max-sm:justify-between max-sm:gap-3 sm:mt-2.5">
              <span className={cn("block text-sm font-semibold leading-snug", released ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
              <span className="cj-small flex shrink-0 items-center gap-1 text-muted-foreground">
                {s.current ? "This page" : released ? "Open" : "Not out yet"}
                {released && !s.current && <ArrowRight className="h-3.5 w-3.5" aria-hidden />}
              </span>
            </span>
          </>
        )
        return (
          <li key={s.key} className="min-w-0">
            {released && !s.current ? (
              <Link prefetch={false} href={s.href!} title={s.title ?? undefined} className={cn(CELL, "border-[var(--cj-border-strong)] transition-colors hover:border-foreground")}>
                {body}
              </Link>
            ) : (
              <div aria-current={s.current ? "step" : undefined} className={cn(CELL, s.current ? "border-foreground" : "border-[var(--cj-border)]")}>
                {body}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
