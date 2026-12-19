import { allowsPartnerAds, readConsent } from "@/lib/ads/consent"
import { documentBlocksAds } from "@/lib/ads/placement"

/** Browser-side check, made just before an Adsterra script would load. */
export function canLoadPartnerAds(): boolean {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
  return !documentBlocksAds(document) && allowsPartnerAds(readConsent(localStorage), timeZone ?? "")
}
