import { allowsPartnerAds, readConsent } from "@/lib/ads/consent"
import { documentBlocksAds } from "@/lib/ads/placement"

/** Browser-side check, made just before an Adsterra script would load. */
export function canLoadPartnerAds(): boolean {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
  return !documentBlocksAds(document) && allowsPartnerAds(readConsent(localStorage), timeZone ?? "")
}

/** Blocks surprise redirects of the whole page; a real click still opens the advertiser. */
export const AD_SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"

const LOAD_AHEAD = "300px 0px"

/** Runs `onNear` once, when the element is about to scroll into view. Returns a cleanup. */
export function onceNearViewport(element: Element, onNear: () => void): () => void {
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      onNear()
    },
    { rootMargin: LOAD_AHEAD }
  )
  observer.observe(element)
  return () => observer.disconnect()
}
