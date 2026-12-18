import { Check } from "lucide-react"

/** The article in a few lines, for readers in a hurry. */
export function KeyTakeaways({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <section aria-label="In short" data-tint="blue" className="cj-tint mb-8 rounded-[16px] border p-5 print:border-black print:bg-transparent sm:p-6">
      <h2 className="cj-h3 text-foreground">In short</h2>
      <ul className="mt-3 space-y-2.5">
        {items.map((t, i) => (
          <li key={i} className="flex items-start gap-3 text-foreground">
            <Check className="mt-1 h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">{t}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
