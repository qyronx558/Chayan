import { ArrowUpRight, FileText } from "lucide-react"
import { isDocumentUrl, type LinkRow } from "@/lib/links/official-links"

/** Every official address of the notice, each named after what it opens. */
export function ImportantLinks({ rows }: { rows: LinkRow[] }) {
  return (
    <ul>
      {rows.map((row) => {
        const Icon = isDocumentUrl(row.url) ? FileText : ArrowUpRight
        return (
          <li key={row.url} className="border-b border-[var(--cj-border)] last:border-b-0">
            <a href={row.url} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3 py-2.5 hover:underline">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold text-foreground">{row.label}</span>
                <span className="cj-small block truncate text-muted-foreground">{row.host}</span>
              </span>
              <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </a>
          </li>
        )
      })}
    </ul>
  )
}
