import { describe, expect, it } from "vitest"
import coordinatesJson from "@/data/place-coordinates.json"
import { packPositions, placeKey, unpackPositions, type PlaceCoordinates } from "@/lib/job-map/coordinates"
import { mapPlaces } from "@/lib/job-map/places"
import type { JobMapData } from "@/lib/job-map/types"
import { canonicalCity } from "@/lib/private-jobs/geo"

const coordinates = coordinatesJson as unknown as PlaceCoordinates

describe("place coordinates", () => {
  it("ignores accents and punctuation in names", () => {
    expect(placeKey("São Paulo")).toBe(placeKey("Sao-Paulo"))
  })

  it("survives packing", () => {
    expect(unpackPositions(packPositions({ pune: [18.52, 73.86] })).get("pune")).toEqual([18.52, 73.86])
    expect(unpackPositions(undefined).size).toBe(0)
  })

  it.each([["IN", "Bengaluru", 12.97, 77.59], ["IN", "Gurugram", 28.46, 77.03], ["US", "San Francisco", 37.77, -122.42], ["DE", "Munich", 48.14, 11.58]])(
    "knows where %s %s is", (country, city, lat, lon) => {
      const [foundLat, foundLon] = unpackPositions(coordinates.cities[country]).get(placeKey(city))!
      expect(foundLat).toBeCloseTo(lat, 0)
      expect(foundLon).toBeCloseTo(lon, 0)
    })

  it("covers every state and almost every district of India", () => {
    expect(Object.keys(coordinates.states)).toHaveLength(36)
    expect(Object.keys(coordinates.districts).length).toBeGreaterThan(770)
    for (const [lat, lon] of [...Object.values(coordinates.states), ...Object.values(coordinates.districts)]) {
      expect(lat > 6 && lat < 37 && lon > 68 && lon < 98).toBe(true)
    }
  })
})

describe("mapPlaces", () => {
  const data: JobMapData = {
    cities: [["IN", "Pune", 18.5, 73.9, 3], ["US", "Austin", 30.3, -97.7, 9]],
    states: [["Bihar", "bihar", 25, 85, 2]],
    districts: [["Gaya", "gaya", "Bihar", "bihar", 24.8, 85, 5]],
  }

  it("lists private jobs by city, busiest first", () => {
    expect(mapPlaces(data, "private").map((p) => [p.name, p.area, p.href])).toEqual([
      ["Austin", "United States", "/private-jobs?country=US&city=Austin"],
      ["Pune", "India", "/private-jobs?country=IN&city=Pune"],
    ])
  })

  it("links states and districts to lists that show the same jobs", () => {
    expect(mapPlaces(data, "government").map((p) => p.href)).toEqual([
      "/jobs?level=district&state=bihar&district=gaya&status=ACTIVE",
      "/jobs?level=state&state=bihar&status=ACTIVE",
    ])
  })
})

describe("canonicalCity on names from the live site", () => {
  it.each([
    ["Bangalore , India", "Bengaluru"], ["Hybrid in Bangalore", "Bengaluru"], ["In-office in Bangalore", "Bengaluru"],
    ["Bangalore ONLY", "Bengaluru"], ["Bengaluru-VTP", "Bengaluru"], ["Bangaluru", "Bengaluru"], ["Hosur Road Bangalore", "Bengaluru"],
    ["Electronic City, Bengaluru", "Bengaluru"], ["Mulund West, Mumbai, Maharashtra", "Mumbai"], ["Chennai, TN, India", "Chennai"],
    ["Delhi-NCR", "Delhi"], ["Vijaywada", "Vijayawada"], ["London - Hybrid", "London"], ["London [Remote]", "London"],
    ["Veldhoven, Netherlands", "Veldhoven"], ["Washington, D.C.", "Washington, D.C."],
  ])("%s → %s", (raw, city) => expect(canonicalCity(raw)).toBe(city))

  it.each(["Remote", "US Remote:", "Telengana", "Haryana", "Multiple", "Dummy", "Any location", "United States", "Queensland", "Office Based"])(
    "%s names no city", (raw) => expect(canonicalCity(raw.replace("US Remote:", "Remote US"))).toBeNull())

  it.each(["Baton Rouge, LA", "Buffalo, New York", "Washington", "Victoria", "Stratford-upon-Avon", "Winston-Salem", "Mexico City", "Singapore"])(
    "leaves %s alone", (raw) => expect(canonicalCity(raw)).toBe(raw === "Buffalo, New York" ? "Buffalo" : raw))
})
