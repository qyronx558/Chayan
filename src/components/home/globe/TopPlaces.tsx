import Link from "next/link"
import { cityJobsUrl } from "@/lib/job-map/links"
import type { MapMode, MapPlace } from "@/lib/job-map/types"

type Shortcut = Pick<MapPlace, "name" | "href"> & { count?: number }

const SHOWN = 6
/** Useful before the counts arrive, and to anyone who never starts the globe. */
const BEFORE_COUNTS: Shortcut[] = ["Bengaluru", "Hyderabad", "Gurugram", "Pune", "Mumbai"].map((name) => ({ name, href: cityJobsUrl("IN", name) }))
const CENTRAL_JOBS: Shortcut = { name: "Central jobs, open to all", href: "/jobs?level=central" }

/** The busiest places as plain links: the globe's keyboard, screen reader and no-3D version. */
export function TopPlaces({ places, mode }: { places: MapPlace[] | null; mode: MapMode }) {
  const busiest: Shortcut[] = places ? places.slice(0, SHOWN) : mode === "private" ? BEFORE_COUNTS : []
  const shortcuts = mode === "government" ? [CENTRAL_JOBS, ...busiest] : busiest
  return (
    <nav aria-label="Places with the most jobs" className="mt-3">
      <ul className="flex flex-wrap justify-center gap-2">
        {shortcuts.map(({ name, href, count }) => (
          <li key={href}>
            <Link prefetch={false} href={href} className="cj-chip">
              {name}
              {count !== undefined && <span className="tabular-nums text-muted-foreground">{count.toLocaleString("en-IN")}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
