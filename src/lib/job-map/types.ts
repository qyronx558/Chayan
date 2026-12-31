export type MapMode = "private" | "government"

/** One dot on the globe: a place with open jobs and the list that shows exactly those jobs. */
export interface MapPlace {
  name: string
  /** Country or state the place is in. */
  area: string
  lat: number
  lon: number
  count: number
  href: string
}

/** What /api/jobs/map sends: short rows, because a few thousand of them travel to the phone. */
export interface JobMapData {
  /** [country code, city, latitude, longitude, open jobs] */
  cities: [string, string, number, number, number][]
  /** [state, state slug, latitude, longitude, open state-level jobs] */
  states: [string, string, number, number, number][]
  /** [district, district slug, state, state slug, latitude, longitude, open jobs] */
  districts: [string, string, string, string, number, number, number][]
}
