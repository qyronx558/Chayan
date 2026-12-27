import { getExternalHostname } from "@/lib/apply-room"
import { formatDate } from "@/lib/utils"

interface Release {
  year: number
  releasedOn: Date
  /** Stored JSON: the pages that prove the date. */
  sources: unknown
}

const sourceUrls = (stored: unknown) => (Array.isArray(stored) ? stored.filter((url): url is string => typeof url === "string" && /^https?:\/\//.test(url)) : [])

export function PastDates({ releases }: { releases: Release[] }) {
  return (
    <table className="w-full text-left">
      <thead className="font-sans text-sm text-muted-foreground">
        <tr className="border-b border-[var(--cj-border)]">
          <th scope="col" className="py-2 pr-4 font-sans font-medium">Year</th>
          <th scope="col" className="py-2 pr-4 font-sans font-medium">Date</th>
          <th scope="col" className="py-2 font-sans font-medium">Source</th>
        </tr>
      </thead>
      <tbody>
        {releases.map(({ year, releasedOn, sources }) => (
          <tr key={year} className="border-b border-[var(--cj-border)] last:border-b-0">
            <td className="py-2.5 pr-4 tabular-nums text-foreground">{year}</td>
            <td className="whitespace-nowrap py-2.5 pr-4 font-semibold tabular-nums text-foreground">{formatDate(releasedOn)}</td>
            <td className="break-all py-2.5 text-sm">
              {sourceUrls(sources).map((url) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer nofollow" className="mr-3 inline-block py-1 underline underline-offset-2">{getExternalHostname(url)}</a>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
