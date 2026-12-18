"use client"

import { useEffect, useState } from "react"
import { BadgeCheck } from "lucide-react"
import { CompanyLogo } from "@/components/private/CompanyLogo"

export interface Highlights {
  pulse: { live: number; today: number; week: number; companies: number }
  tiles: { remote: number; fresher: number; internship: number; walkin: number; highSalary: number }
  companies: { id: string; name: string; slug: string; logo: string | null; verifiedStatus: string; open: number; fresh: number }[]
  skills: { name: string; count: number }[]
}

/** Live counts, companies hiring and popular skills. `null` until loaded, and when it fails. */
export function useHighlights(): Highlights | null {
  const [data, setData] = useState<Highlights | null>(null)
  useEffect(() => {
    let alive = true
    fetch("/api/private-jobs/highlights")
      .then((r) => r.json())
      .then((json) => {
        if (alive && json.success) setData(json.data as Highlights)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return data
}

const STRIP_SIZE = 8

/** One row of companies with open jobs. Picking one filters the list; picking it again clears it. */
export function HiringNow({ companies, selectedId, onPick }: { companies: Highlights["companies"]; selectedId: string; onPick: (id: string) => void }) {
  if (companies.length < 2) return null
  return (
    <section aria-labelledby="hiring-now" className="mt-4 sm:mt-6">
      <h2 id="hiring-now" className="cj-h3 text-foreground max-sm:sr-only">Companies hiring now</h2>
      <ul className="cj-scroll -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:mt-2 sm:px-6 lg:mx-0 lg:px-0">
        {companies.slice(0, STRIP_SIZE).map((c) => (
          <li key={c.id} className="shrink-0">
            <button type="button" aria-pressed={selectedId === c.id} onClick={() => onPick(c.id)} className="cj-chip !h-11 !pl-1.5">
              <CompanyLogo name={c.name} logo={c.logo} size={32} className="!rounded-full text-[11px]" />
              <span className="max-w-32 truncate">{c.name}</span>
              {c.verifiedStatus === "VERIFIED" && <BadgeCheck className="h-4 w-4 shrink-0" aria-label="Verified employer" role="img" />}
              <span className="tabular-nums opacity-70">
                {c.open.toLocaleString("en-IN")}
                <span className="sr-only"> open jobs</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
