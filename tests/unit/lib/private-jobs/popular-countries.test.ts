import { expect, it } from "vitest"
import { countryName } from "@/lib/private-jobs/geo"
import { POPULAR_COUNTRIES } from "@/lib/private-jobs/popular-countries"

it("names every country as the job list does and links to its filter", () => {
  for (const { code, label, href } of POPULAR_COUNTRIES) {
    expect(countryName(code)).toBe(label)
    expect(href).toBe(`/private-jobs?country=${code}`)
  }
  expect(POPULAR_COUNTRIES.map((country) => country.code)).not.toContain("IN")
})
