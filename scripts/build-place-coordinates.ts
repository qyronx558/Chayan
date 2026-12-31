/**
 * Writes src/data/place-coordinates.json: where each city, Indian state and
 * district is, for the jobs globe. Run only when the place list must change.
 *
 *   1. Download cities5000.zip and IN.zip from https://download.geonames.org/export/dump/ and unzip them
 *   2. npx tsx scripts/build-place-coordinates.ts <cities5000.txt> <IN.txt>
 *
 * Data: GeoNames (CC BY 4.0), credited under the globe.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { canonicalStateSlug, readLocationsCsv } from "../src/lib/location-seed"
import { packPositions, placeKey, type LatLon, type PlaceCoordinates } from "../src/lib/job-map/coordinates"
import { toSlug } from "../src/lib/locations"
import { KNOWN_CITIES } from "../src/lib/private-jobs/geo"

interface Place {
  name: string
  names: string[]
  alternates: string[]
  lat: number
  lon: number
  kind: string
  country: string
  admin1: string
  population: number
}

/** Districts GeoNames spells differently or doesn't have yet: the town that runs the district. */
const DISTRICT_TOWNS: Record<string, string> = {
  "andhra-pradesh/ananthapuramu": "Anantapur",
  "andhra-pradesh/dr-b-r-ambedkar-konaseema": "Amalapuram",
  "arunachal-pradesh/itanagar-capital-complex": "Itanagar",
  "arunachal-pradesh/leparada": "Basar",
  "assam/south-salmara-mankachar": "Hatsingimari",
  "assam/sribhumi": "Karimganj",
  "chhattisgarh/gaurela-pendra-marwahi": "Pendra",
  "chhattisgarh/khairagarh-chhuikhadan-gandai": "Khairagarh",
  "chhattisgarh/manendragarh-chirmiri-bharatpur": "Manendragarh",
  "chhattisgarh/mohla-manpur-ambagarh-chowki": "Ambagarh Chauki",
  "gujarat/aravalli": "Modasa",
  "gujarat/vav-tharad": "Tharad",
  "karnataka/bengaluru-south": "Ramanagara",
  "karnataka/vijayanagara": "Hospet",
  "mizoram/siaha": "Saiha",
  "punjab/shaheed-bhagat-singh-nagar": "Nawanshahr",
  "rajasthan/didwana-kuchaman": "Didwana",
  "rajasthan/khairthal-tijara": "Khairthal",
  "rajasthan/kotputli-behror": "Kotputli",
  "tamil-nadu/tirupathur": "Tirupattur",
}

const round = (degrees: string) => Math.round(Number(degrees) * 100) / 100

function readPlaces(file: string): Place[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.split("\t"))
    .filter((f) => f.length >= 15 && /^(ADM[12]$|PPL)/.test(f[7]))
    .map((f) => ({
      name: f[1],
      names: [f[1], f[2]].map(placeKey),
      alternates: f[3].split(",").map(placeKey),
      lat: round(f[4]),
      lon: round(f[5]),
      kind: f[7],
      country: f[8],
      admin1: f[10],
      population: Number(f[14]),
    }))
}

function groupByState(places: Place[]): Map<string, Place[]> {
  const groups = new Map<string, Place[]>()
  for (const place of places) {
    const group = groups.get(place.admin1)
    if (group) group.push(place)
    else groups.set(place.admin1, [place])
  }
  return groups
}

const biggestFirst = (a: Place, b: Place) => b.population - a.population

function cityCoordinates(places: Place[]): PlaceCoordinates["cities"] {
  const cities: Record<string, Record<string, LatLon>> = {}
  const sorted = [...places].sort(biggestFirst)
  const add = (country: string, key: string, place: Place) => {
    cities[country] ??= {}
    cities[country][key] ??= [place.lat, place.lon]
  }
  for (const place of sorted) for (const name of place.names) if (name) add(place.country, name, place)
  for (const [city, country] of KNOWN_CITIES) {
    const key = placeKey(city)
    if (cities[country]?.[key]) continue
    const place = sorted.find((p) => p.country === country && p.alternates.includes(key))
    if (place) add(country, key, place)
    else console.log(`No coordinates for known city ${city}, ${country}`)
  }
  return Object.fromEntries(Object.entries(cities).map(([country, positions]) => [country, packPositions(positions)]))
}

function indianRegions(places: Place[]): Pick<PlaceCoordinates, "states" | "districts"> {
  const states: PlaceCoordinates["states"] = {}
  const districts: PlaceCoordinates["districts"] = {}
  const regions = places.filter((p) => p.kind === "ADM1")
  const areasByState = groupByState(places.filter((p) => p.kind === "ADM2"))
  const townsByState = groupByState(places.filter((p) => p.kind.startsWith("PPL")).sort(biggestFirst))
  const clean = (key: string) => key.replace(/ district$/, "")
  const matches = (key: string) => (p: Place) => p.names.map(clean).includes(key) || p.alternates.map(clean).includes(key)

  for (const row of readLocationsCsv()) {
    const stateSlug = canonicalStateSlug(row.state)
    const region = regions.find(matches(placeKey(row.state).replace(/^the /, "")))
    if (!region) {
      if (!states[stateSlug]) console.log(`No coordinates for state ${row.state}`)
      continue
    }
    states[stateSlug] = [region.lat, region.lon]
    const id = `${stateSlug}/${toSlug(row.district)}`
    const key = placeKey(DISTRICT_TOWNS[id] ?? row.district)
    const towns = townsByState.get(region.admin1) ?? []
    const place =
      areasByState.get(region.admin1)?.find(matches(key)) ??
      towns.find((p) => p.names.includes(key)) ??
      towns.find(matches(key))
    if (place) districts[id] = [place.lat, place.lon]
    else console.log(`No coordinates for district ${id}`)
  }
  return { states, districts }
}

const [citiesFile, indiaFile] = process.argv.slice(2)
if (!citiesFile || !indiaFile) throw new Error("Usage: build-place-coordinates.ts <cities5000.txt> <IN.txt>")
const coordinates: PlaceCoordinates = { cities: cityCoordinates(readPlaces(citiesFile)), ...indianRegions(readPlaces(indiaFile)) }
writeFileSync("src/data/place-coordinates.json", JSON.stringify(coordinates))
console.log(`${Object.keys(coordinates.states).length} states, ${Object.keys(coordinates.districts).length} districts`)
