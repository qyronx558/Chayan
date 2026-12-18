import { ChevronDown } from "lucide-react"
import type { FaqItem } from "@/lib/blog-prose"

export function FaqBlock({ items }: { items: FaqItem[] }) {
  if (!items.length) return null
  return (
    <section className="mt-10" aria-label="Frequently asked questions">
      <h2 className="cj-h2 text-foreground">Common questions</h2>
      <div className="mt-3 divide-y divide-[var(--cj-border)] border-y border-[var(--cj-border)]">
        {items.map((f, i) => (
          <details key={i} className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3.5 font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              {f.q}
              <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-4 pr-9 leading-7 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
