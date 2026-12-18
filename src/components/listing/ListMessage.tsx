import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

/** Empty or failed list: what happened, and the one thing to do about it. */
export function ListMessage({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="cj-card flex flex-col items-center px-6 py-14 text-center">
      <span className="cj-tile h-12 w-12 text-muted-foreground">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h2 className="cj-h3 mt-4 text-foreground">{title}</h2>
      <p className="mt-1 max-w-sm text-muted-foreground">{text}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  )
}
