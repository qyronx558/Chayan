import { toScreen, wrapLongitude, type GlobeView } from "./view"
import type { MapPlace } from "./types"

/** Nearby places drawn as one dot. It sits on its busiest place. */
export interface Cluster {
  lat: number
  lon: number
  count: number
  /** Busiest first. */
  places: MapPlace[]
}

const MIN_RADIUS = 4
const MAX_RADIUS = 17
/** A finger is less exact than the dot is big. */
const TOUCH_MARGIN = 10
const RADIANS = Math.PI / 180

/** Degrees within which dots merge: about 5 for the whole world, near 0 when zoomed right in. */
export function mergeDistance(cameraDistance: number): number {
  return Math.max(0.15, (cameraDistance - 1) * 2.2)
}

/** `places` must be sorted busiest first, so every dot starts from the biggest place around. */
export function clusterPlaces(places: MapPlace[], degrees: number): Cluster[] {
  const grid = new Map<string, Cluster[]>()
  const clusters: Cluster[] = []
  const cell = (value: number) => Math.floor(value / degrees)
  for (const place of places) {
    const row = cell(place.lat)
    const column = cell(place.lon)
    const nearby: Cluster[] = []
    for (let r = row - 1; r <= row + 1; r++) for (let c = column - 1; c <= column + 1; c++) nearby.push(...(grid.get(`${r}:${c}`) ?? []))
    const home = nearby.find((cluster) => {
      const eastWest = wrapLongitude(cluster.lon - place.lon) * Math.cos(place.lat * RADIANS)
      return Math.hypot(cluster.lat - place.lat, eastWest) <= degrees
    })
    if (home) {
      home.places.push(place)
      home.count += place.count
      continue
    }
    const cluster = { lat: place.lat, lon: place.lon, count: place.count, places: [place] }
    clusters.push(cluster)
    const key = `${row}:${column}`
    grid.set(key, [...(grid.get(key) ?? []), cluster])
  }
  return clusters
}

/** Dot size in pixels: grows with the number of jobs, slowly, so San Francisco doesn't hide its neighbours. */
export function dotRadius(count: number): number {
  return Math.min(MAX_RADIUS, MIN_RADIUS + Math.log10(Math.max(1, count)) * 3.4)
}

/** The visible dot under the pointer, or null. */
export function clusterAt(clusters: Cluster[], view: GlobeView, size: number, pointer: { x: number; y: number }): Cluster | null {
  let best: Cluster | null = null
  let bestDistance = Infinity
  for (const cluster of clusters) {
    const at = toScreen(cluster, view, size)
    if (!at) continue
    const distance = Math.hypot(at.x - pointer.x, at.y - pointer.y) - dotRadius(cluster.count)
    if (distance < bestDistance && distance <= TOUCH_MARGIN) {
      best = cluster
      bestDistance = distance
    }
  }
  return best
}
