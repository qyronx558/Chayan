export type ConsentChoice = "accepted" | "declined"

export const CONSENT_KEY = "ChayanJobs-cookie-consent"

type ConsentValue = "granted" | "denied"

interface AdsWindow {
  gtag?: (...args: unknown[]) => void
  dataLayer?: unknown[]
  adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number }
}

export function readConsent(storage: Pick<Storage, "getItem">): ConsentChoice | null {
  const value = storage.getItem(CONSENT_KEY)
  return value === "accepted" || value === "declined" ? value : null
}

export function saveConsent(storage: Pick<Storage, "setItem">, choice: ConsentChoice): void {
  storage.setItem(CONSENT_KEY, choice)
}

export function consentSignals(choice: ConsentChoice): Record<string, ConsentValue> {
  const value: ConsentValue = choice === "accepted" ? "granted" : "denied"
  return {
    analytics_storage: value,
    ad_user_data: value,
    ad_personalization: value,
  }
}

export function applyConsent(win: AdsWindow, choice: ConsentChoice): void {
  win.dataLayer = win.dataLayer ?? []
  const gtag = win.gtag ?? ((...args: unknown[]) => win.dataLayer!.push(args))
  gtag("consent", "update", consentSignals(choice))
  const adQueue = (win.adsbygoogle = win.adsbygoogle ?? [])
  adQueue.requestNonPersonalizedAds = choice === "accepted" ? 0 : 1
}

const EUROPEAN_TIME_ZONE = /^(?:Europe\/|Atlantic\/(?:Azores|Canary|Faroe|Madeira|Reykjavik)|Asia\/(?:Nicosia|Famagusta))/

/**
 * Adsterra has no non-personalised mode, so declining turns it off completely.
 * Where the law needs consent first, it waits for an explicit "accept".
 */
export function allowsPartnerAds(choice: ConsentChoice | null, timeZone: string): boolean {
  if (choice) return choice === "accepted"
  return !EUROPEAN_TIME_ZONE.test(timeZone)
}
