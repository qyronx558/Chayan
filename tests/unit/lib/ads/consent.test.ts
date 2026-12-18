import { describe, expect, it } from "vitest"
import { applyConsent, consentSignals, readConsent, saveConsent } from "@/lib/ads/consent"
import { consentDefaultScript } from "@/lib/ads/consent-default"

function memoryStorage() {
  const values = new Map<string, string>()
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) }
}

describe("consent storage", () => {
  it("returns null before the visitor chooses", () => {
    expect(readConsent(memoryStorage())).toBeNull()
  })

  it("round-trips a choice", () => {
    const storage = memoryStorage()
    saveConsent(storage, "declined")
    expect(readConsent(storage)).toBe("declined")
  })

  it("ignores unknown stored values", () => {
    const storage = memoryStorage()
    storage.setItem("ChayanJobs-cookie-consent", "maybe")
    expect(readConsent(storage)).toBeNull()
  })
})

describe("applyConsent", () => {
  it("denies analytics and personalisation and asks for non-personalised ads on decline", () => {
    const calls: unknown[][] = []
    const win: Parameters<typeof applyConsent>[0] = { gtag: (...args) => void calls.push(args) }
    applyConsent(win, "declined")
    expect(calls).toEqual([["consent", "update", consentSignals("declined")]])
    expect(consentSignals("declined")).toEqual({ analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" })
    expect(win.adsbygoogle?.requestNonPersonalizedAds).toBe(1)
  })

  it("grants everything on accept, queueing on dataLayer when gtag is not loaded yet", () => {
    const win: Parameters<typeof applyConsent>[0] = {}
    applyConsent(win, "accepted")
    expect(win.dataLayer).toHaveLength(1)
    expect(win.adsbygoogle?.requestNonPersonalizedAds).toBe(0)
  })
})

describe("consentDefaultScript", () => {
  it("denies by default in consent regions and reads the stored choice", () => {
    const script = consentDefaultScript()
    expect(script).toContain("'consent','default'")
    expect(script).toContain('"GB"')
    expect(script).toContain('"DE"')
    expect(script).toContain('"ChayanJobs-cookie-consent"')
  })
})
