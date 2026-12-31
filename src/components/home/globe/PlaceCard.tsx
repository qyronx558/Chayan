import Link from "next/link"
import { ArrowRight, X, ZoomIn } from "lucide-react"
import type { Cluster } from "@/lib/job-map/cluster"
import { openJobs } from "./shared"

const SHOWN_PLACES = 4

/** What a selected dot stands for, with a link to each place's jobs. */
export function PlaceCard({ cluster, onClose, onZoom }: { cluster: Cluster; onClose: () => void; onZoom: () => void }) {
  const { places } = cluster
  const [first] = places
  const hidden = places.length - SHOWN_PLACES
  return (
    <div className="cj-card absolute inset-x-2 bottom-2 z-10 p-4 text-left sm:inset-x-auto sm:left-1/2 sm:w-80 sm:-translate-x-1/2" data-place-card>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="cj-h3 truncate text-foreground">{places.length === 1 ? first.name : `${first.name} and nearby`}</p>
          <p className="cj-small text-muted-foreground">
            {places.length === 1 ? `${first.area} · ` : ""}
            {openJobs(cluster.count)}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="cj-icon-btn -mr-2 -mt-2">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {places.length === 1 ? (
        <Link prefetch={false} href={first.href} className="cj-btn cj-btn-primary mt-3 w-full">
          See jobs
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      ) : (
        <>
          <ul className="mt-1">
            {places.slice(0, SHOWN_PLACES).map((place) => (
              <li key={place.href}>
                <Link prefetch={false} href={place.href} className="cj-row -mx-2 flex min-h-10 items-center justify-between gap-3 px-2">
                  <span className="truncate font-medium text-foreground">{place.name}</span>
                  <span className="cj-badge">{place.count.toLocaleString("en-IN")}</span>
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" onClick={onZoom} className="cj-link min-h-10">
            <ZoomIn className="h-4 w-4" aria-hidden />
            {hidden > 0 ? `Zoom in for ${hidden.toLocaleString("en-IN")} more ${hidden === 1 ? "place" : "places"}` : "Zoom in"}
          </button>
        </>
      )}
    </div>
  )
}
