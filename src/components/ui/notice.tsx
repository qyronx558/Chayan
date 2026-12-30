import type { ReactNode } from "react"
import { CheckCircle2, CircleAlert, Info, TriangleAlert, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

type NoticeTone = "info" | "success" | "warn" | "alert"

const TONES: Record<NoticeTone, { icon: LucideIcon; box: string; ink: string }> = {
  info: { icon: Info, box: "border-ap-info bg-ap-info-soft", ink: "text-ap-info" },
  success: { icon: CheckCircle2, box: "border-ap-good bg-ap-good-soft", ink: "text-ap-good" },
  warn: { icon: TriangleAlert, box: "border-ap-warn bg-ap-warn-soft", ink: "text-ap-warn" },
  alert: { icon: CircleAlert, box: "border-brick bg-ap-bad-soft", ink: "text-ap-bad" },
}

/** A message that stays in the page, next to what it is about. */
export function Notice({ tone = "info", title, action, className, children }: { tone?: NoticeTone; title?: string; action?: ReactNode; className?: string; children?: ReactNode }) {
  const { icon: Icon, box, ink } = TONES[tone]
  return (
    <div data-notice role={tone === "alert" ? "alert" : "status"} className={cn("flex items-start gap-3 border-l-[3px] px-4 py-3", box, className)}>
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", ink)} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1 text-[0.9375rem] leading-relaxed text-foreground">
        {title && <p className="font-display text-base font-bold">{title}</p>}
        {children && <div>{children}</div>}
        {action && <div className="pt-1.5">{action}</div>}
      </div>
    </div>
  )
}
