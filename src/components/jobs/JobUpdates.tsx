import { formatDate } from "@/lib/utils"

export interface JobUpdateEntry {
  id: string
  summary: string
  /** ISO date */
  date: string
}

export function JobUpdates({ updates }: { updates: JobUpdateEntry[] }) {
  return (
    <ol>
      {updates.map((update) => (
        <li key={update.id} className="grid gap-1 border-b border-[var(--cj-border)] py-3 first:pt-0 last:border-b-0 last:pb-0 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-6">
          <time dateTime={update.date} className="text-sm tabular-nums text-muted-foreground">{formatDate(update.date)}</time>
          <span className="min-w-0 break-words text-foreground">{update.summary}</span>
        </li>
      ))}
    </ol>
  )
}
