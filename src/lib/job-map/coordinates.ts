/** Latitude and longitude in degrees. */
export type LatLon = [lat: number, lon: number]

export interface PlaceCoordinates {
  /** Country code → packed positions ("pune:18.52:73.86|…"), unpacked only for countries that have jobs. */
  cities: Record<string, string>
  /** Indian state slug → position. */
  states: Record<string, LatLon>
  /** "state-slug/district-slug" → position. */
  districts: Record<string, LatLon>
}

/** One spelling for look-ups: "São Paulo" and "Sao-Paulo" are the same place. */
export function placeKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

export function packPositions(positions: Record<string, LatLon>): string {
  return Object.entries(positions)
    .map(([key, [lat, lon]]) => `${key}:${lat}:${lon}`)
    .join("|")
}

export function unpackPositions(packed: string | undefined): Map<string, LatLon> {
  const positions = new Map<string, LatLon>()
  for (const entry of packed?.split("|") ?? []) {
    const [key, lat, lon] = entry.split(":")
    if (key) positions.set(key, [Number(lat), Number(lon)])
  }
  return positions
}
