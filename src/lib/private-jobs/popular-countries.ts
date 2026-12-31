import { countryJobsUrl } from "@/lib/job-map/links"

/**
 * Countries outside India with the most open private jobs (each had over 200 in
 * December 2026). A fixed list, so menus cost no request; the full list with
 * live counts is the Country filter on the private jobs page.
 */
const COUNTRIES = [
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["CA", "Canada"],
  ["DE", "Germany"],
  ["SG", "Singapore"],
  ["AE", "United Arab Emirates"],
  ["AU", "Australia"],
  ["FR", "France"],
  ["JP", "Japan"],
  ["MY", "Malaysia"],
  ["NL", "Netherlands"],
  ["IE", "Ireland"],
] as const

export const POPULAR_COUNTRIES = COUNTRIES.map(([code, label]) => ({ code, label, href: countryJobsUrl(code) }))
