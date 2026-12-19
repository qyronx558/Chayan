import { expect, it } from "vitest"
import { allowsPartnerAds } from "@/lib/ads/consent"

it.each([
  ["accepted", "Europe/Berlin", true],
  ["accepted", "Asia/Kolkata", true],
  ["declined", "Asia/Kolkata", false],
  [null, "Asia/Kolkata", true],
  [null, "Europe/Berlin", false],
  [null, "Atlantic/Canary", false],
] as const)("choice %s in %s", (choice, timeZone, expected) => {
  expect(allowsPartnerAds(choice, timeZone)).toBe(expected)
})
