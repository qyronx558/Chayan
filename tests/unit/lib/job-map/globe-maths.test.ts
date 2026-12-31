import { describe, expect, it } from "vitest"
import { clusterAt, clusterPlaces, dotRadius, mergeDistance } from "@/lib/job-map/cluster"
import type { MapPlace } from "@/lib/job-map/types"
import { blendViews, dragView, INDIA_VIEW, MAX_DISTANCE, MIN_DISTANCE, toScreen, WORLD_VIEW, zoomView, zoomViewAt } from "@/lib/job-map/view"

const SIZE = 500
const place = (name: string, lat: number, lon: number, count = 1): MapPlace => ({ name, lat, lon, count, area: "", href: `/${name}` })
const mumbai = place("Mumbai", 19.07, 72.88, 144)
const thane = place("Thane", 19.2, 72.97, 10)
const delhi = place("Delhi", 28.65, 77.23, 30)

describe("toScreen", () => {
  it("puts the place the camera looks at in the middle", () => {
    const at = toScreen(INDIA_VIEW, INDIA_VIEW, SIZE)
    expect(at?.x).toBeCloseTo(SIZE / 2)
    expect(at?.y).toBeCloseTo(SIZE / 2)
  })

  it("shows north above and east to the right", () => {
    const middle = SIZE / 2
    expect(toScreen({ lat: 30, lon: 80 }, INDIA_VIEW, SIZE)!.y).toBeLessThan(middle)
    expect(toScreen({ lat: 22, lon: 88 }, INDIA_VIEW, SIZE)!.x).toBeGreaterThan(middle)
  })

  it("hides places on the far side", () => {
    expect(toScreen({ lat: 37, lon: -122 }, WORLD_VIEW, SIZE)).toBeNull()
  })
})

describe("moving the view", () => {
  it("keeps the ground under the finger while dragging", () => {
    const before = toScreen(INDIA_VIEW, INDIA_VIEW, SIZE)!
    const after = toScreen(INDIA_VIEW, dragView(INDIA_VIEW, 40, 25, SIZE), SIZE)!
    expect(after.x - before.x).toBeCloseTo(40, -1)
    expect(after.y - before.y).toBeCloseTo(25, -1)
  })

  it("never tips over a pole", () => {
    expect(dragView(WORLD_VIEW, 0, 5000, SIZE).lat).toBeLessThanOrEqual(80)
  })

  it("stops zooming at both ends", () => {
    let near = WORLD_VIEW
    for (let i = 0; i < 20; i++) near = zoomView(near, "in")
    expect(near.distance).toBe(MIN_DISTANCE)
    expect(zoomView(WORLD_VIEW, "out").distance).toBe(MAX_DISTANCE)
  })

  it("zooms towards the fingers, keeping the place under them still", () => {
    const at = toScreen(mumbai, INDIA_VIEW, SIZE)!
    const after = toScreen(mumbai, zoomViewAt(INDIA_VIEW, 1.2, at, SIZE), SIZE)!
    expect(Math.hypot(after.x - at.x, after.y - at.y)).toBeLessThan(4)
  })

  it("reports no change when it can't zoom further", () => {
    expect(zoomViewAt(WORLD_VIEW, 0.5, { x: 10, y: 10 }, SIZE)).toBe(WORLD_VIEW)
  })

  it("flies the short way across the date line", () => {
    const halfway = blendViews({ lat: 0, lon: 170, distance: 2 }, { lat: 0, lon: -170, distance: 2 }, 0.5)
    expect(Math.abs(halfway.lon)).toBeCloseTo(180)
  })
})

describe("clusterPlaces", () => {
  it("merges neighbours and names the dot after the busiest", () => {
    const clusters = clusterPlaces([mumbai, delhi, thane], 1)
    expect(clusters.map((c) => [c.places[0].name, c.count])).toEqual([["Mumbai", 154], ["Delhi", 30]])
  })

  it("separates them again close up, and never loses a job", () => {
    const places = [mumbai, delhi, thane]
    for (const degrees of [0.05, 1, 5, 40]) {
      expect(clusterPlaces(places, degrees).reduce((sum, c) => sum + c.count, 0)).toBe(184)
    }
    expect(clusterPlaces(places, 0.05)).toHaveLength(3)
    expect(mergeDistance(MIN_DISTANCE)).toBeLessThan(mergeDistance(MAX_DISTANCE))
  })
})

describe("clusterAt", () => {
  const clusters = clusterPlaces([mumbai, delhi], 0.5)

  it("finds the dot under the pointer", () => {
    const at = toScreen(delhi, INDIA_VIEW, SIZE)!
    expect(clusterAt(clusters, INDIA_VIEW, SIZE, { x: at.x + 3, y: at.y })?.places[0].name).toBe("Delhi")
  })

  it("finds nothing on empty ground", () => {
    expect(clusterAt(clusters, INDIA_VIEW, SIZE, { x: 5, y: 5 })).toBeNull()
  })

  it("draws busier places bigger, up to a limit", () => {
    expect(dotRadius(1000)).toBeGreaterThan(dotRadius(10))
    expect(dotRadius(1e9)).toBe(17)
  })
})
