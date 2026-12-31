import { countryName } from "@/lib/private-jobs/geo"
import type { JobMapData, MapMode, MapPlace } from "./types"
import { cityJobsUrl, districtJobsUrl, stateJobsUrl } from "./links"

/** Turns the short rows of /api/jobs/map into dots, busiest first. */
export function mapPlaces(data: JobMapData, mode: MapMode): MapPlace[] {
  const places: MapPlace[] =
    mode === "private"
      ? data.cities.map(([country, name, lat, lon, count]) => ({
          name, area: countryName(country), lat, lon, count, href: cityJobsUrl(country, name),
        }))
      : [
          ...data.states.map(([name, slug, lat, lon, count]) => ({
            name, area: "State-wide jobs", lat, lon, count, href: stateJobsUrl(slug),
          })),
          ...data.districts.map(([name, slug, state, stateSlug, lat, lon, count]) => ({
            name, area: state, lat, lon, count, href: districtJobsUrl(stateSlug, slug),
          })),
        ]
  return places.sort((a, b) => b.count - a.count)
}
