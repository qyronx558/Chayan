/** Where the camera looks: a point on the globe and the distance from its centre (the globe's radius is 1). */
export interface GlobeView {
  lat: number
  lon: number
  distance: number
}

export const FIELD_OF_VIEW = 40
export const WORLD_VIEW: GlobeView = { lat: 18, lon: 78, distance: 3.25 }
export const INDIA_VIEW: GlobeView = { lat: 22, lon: 80, distance: 1.75 }
export const MIN_DISTANCE = 1.2
export const MAX_DISTANCE = WORLD_VIEW.distance
/** Closer than this, the sharper Earth picture is worth its download. */
export const SHARP_PICTURE_DISTANCE = 2
const MAX_LATITUDE = 80
const ZOOM_STEP = 1.6

export type Vector = [x: number, y: number, z: number]
const RADIANS = Math.PI / 180

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const wrapLongitude = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180

/** Position on the unit sphere, matching how three.js wraps a picture around one. */
export function toVector(lat: number, lon: number): Vector {
  const cosLat = Math.cos(lat * RADIANS)
  return [cosLat * Math.cos(lon * RADIANS), Math.sin(lat * RADIANS), -cosLat * Math.sin(lon * RADIANS)]
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export interface ScreenPoint {
  x: number
  y: number
}

/** Where a place appears on a square canvas; null when it is on the far side of the globe. */
export function toScreen(place: { lat: number; lon: number }, view: GlobeView, size: number): ScreenPoint | null {
  const point = toVector(place.lat, place.lon)
  const toCamera = toVector(view.lat, view.lon)
  const towardsCamera = dot(point, toCamera)
  const isBehindHorizon = towardsCamera * view.distance <= 1
  if (isBehindHorizon) return null
  const right = toVector(0, view.lon + 90)
  const up = toVector(view.lat + 90, view.lon)
  const scale = size / 2 / Math.tan((FIELD_OF_VIEW / 2) * RADIANS) / (view.distance - towardsCamera)
  return { x: size / 2 + dot(point, right) * scale, y: size / 2 - dot(point, up) * scale }
}

/** The view after dragging the globe by some pixels: the ground follows the finger. */
export function dragView(view: GlobeView, dx: number, dy: number, size: number): GlobeView {
  const groundPerPixel = (2 * Math.tan((FIELD_OF_VIEW / 2) * RADIANS) * (view.distance - 1)) / size / RADIANS
  const degreesPerPixel = clamp(groundPerPixel, 0.01, 0.4)
  return {
    ...view,
    lat: clamp(view.lat + dy * degreesPerPixel, -MAX_LATITUDE, MAX_LATITUDE),
    lon: wrapLongitude(view.lon - (dx * degreesPerPixel) / Math.max(0.3, Math.cos(view.lat * RADIANS))),
  }
}

export function zoomView(view: GlobeView, direction: "in" | "out"): GlobeView {
  const height = (view.distance - 1) * (direction === "in" ? 1 / ZOOM_STEP : ZOOM_STEP)
  return { ...view, distance: clamp(1 + height, MIN_DISTANCE, MAX_DISTANCE) }
}

/** Zooms by a factor (above 1 is closer) and keeps the ground under `at` where it is. */
export function zoomViewAt(view: GlobeView, factor: number, at: ScreenPoint, size: number): GlobeView {
  const distance = clamp(1 + (view.distance - 1) / factor, MIN_DISTANCE, MAX_DISTANCE)
  if (distance === view.distance) return view
  const growth = (view.distance - 1) / (distance - 1) - 1
  return dragView({ ...view, distance }, (size / 2 - at.x) * growth, (size / 2 - at.y) * growth, size)
}

/** The view part-way between two others, turning the short way round. */
export function blendViews(from: GlobeView, to: GlobeView, progress: number): GlobeView {
  const mix = (a: number, b: number) => a + (b - a) * progress
  return {
    lat: mix(from.lat, to.lat),
    lon: wrapLongitude(from.lon + wrapLongitude(to.lon - from.lon) * progress),
    distance: mix(from.distance, to.distance),
  }
}
