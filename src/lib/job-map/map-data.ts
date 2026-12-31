import { unstable_cache } from "next/cache"
import { prisma } from "@/lib/prisma"
import coordinatesJson from "@/data/place-coordinates.json"
import { placeKey, unpackPositions, type LatLon, type PlaceCoordinates } from "./coordinates"
import type { JobMapData } from "./types"

const coordinates = coordinatesJson as unknown as PlaceCoordinates
const LIVE = { status: "ACTIVE", moderation: "APPROVED" } as const

/** Cities without known coordinates are left out, never guessed. */
async function readCities(): Promise<JobMapData["cities"]> {
  const rows = await prisma.privateJob.groupBy({
    by: ["country", "city"],
    where: { ...LIVE, country: { not: null }, city: { not: null } },
    _count: { _all: true },
  })
  const unpacked = new Map<string, Map<string, LatLon>>()
  const positionOf = (country: string, city: string) => {
    if (!unpacked.has(country)) unpacked.set(country, unpackPositions(coordinates.cities[country]))
    return unpacked.get(country)?.get(placeKey(city))
  }
  return rows.flatMap(({ country, city, _count }) => {
    const position = country && city ? positionOf(country, city) : undefined
    return position ? [[country, city, ...position, _count._all] as JobMapData["cities"][number]] : []
  })
}

async function readRegions(): Promise<Pick<JobMapData, "states" | "districts">> {
  const rows = await prisma.job.groupBy({
    by: ["jobLevel", "stateId", "districtId"],
    where: { ...LIVE, jobLevel: { in: ["STATE", "DISTRICT"] } },
    _count: { _all: true },
  })
  const idsOf = (key: "stateId" | "districtId") => [...new Set(rows.flatMap((row) => row[key] ?? []))]
  const [states, districts] = await Promise.all([
    prisma.state.findMany({ where: { id: { in: idsOf("stateId") } }, select: { id: true, name: true, slug: true } }),
    prisma.district.findMany({ where: { id: { in: idsOf("districtId") } }, select: { id: true, name: true, slug: true } }),
  ])
  const stateById = new Map(states.map((state) => [state.id, state]))
  const districtById = new Map(districts.map((district) => [district.id, district]))

  const result: Pick<JobMapData, "states" | "districts"> = { states: [], districts: [] }
  const stateCounts = new Map<string, number>()
  for (const { jobLevel, stateId, districtId, _count } of rows) {
    const state = stateById.get(stateId ?? "")
    if (!state) continue
    if (jobLevel === "STATE") {
      stateCounts.set(state.id, (stateCounts.get(state.id) ?? 0) + _count._all)
      continue
    }
    const district = districtById.get(districtId ?? "")
    const position = district && (coordinates.districts[`${state.slug}/${district.slug}`] ?? coordinates.states[state.slug])
    if (position) result.districts.push([district.name, district.slug, state.name, state.slug, ...position, _count._all])
  }
  for (const [id, count] of stateCounts) {
    const state = stateById.get(id)
    const position = state && coordinates.states[state.slug]
    if (position) result.states.push([state.name, state.slug, ...position, count])
  }
  return result
}

export const MAP_REFRESH_SECONDS = 86400

/**
 * Open jobs per place. All visitors share one copy that is read from the
 * database once a day. It has no cache tag on purpose: the job sync would
 * otherwise wake the database for the map several times a day.
 */
export const getJobMapData = unstable_cache(
  async (): Promise<JobMapData> => {
    const [cities, regions] = await Promise.all([readCities(), readRegions()])
    return { cities, ...regions }
  },
  ["job-map"],
  { revalidate: MAP_REFRESH_SECONDS }
)
