/** Lists that show exactly the jobs a dot counts. Kept apart from places.ts so pages can link without loading the country names. */
const listUrl = (path: string, filters: Record<string, string>) => `${path}?${new URLSearchParams(filters)}`

export const countryJobsUrl = (country: string) => listUrl("/private-jobs", { country })
export const cityJobsUrl = (country: string, city: string) => listUrl("/private-jobs", { country, city })
export const stateJobsUrl = (state: string) => listUrl("/jobs", { level: "state", state, status: "ACTIVE" })
export const districtJobsUrl = (state: string, district: string) =>
  listUrl("/jobs", { level: "district", state, district, status: "ACTIVE" })
