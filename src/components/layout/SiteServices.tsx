import { Suspense } from "react"
import { AdSenseScript } from "@/components/ads/AdSenseScript"
import { Tracker } from "@/components/analytics/Tracker"
import { isProduction } from "@/lib/app-env"
import { consentDefaultScript } from "@/lib/ads/consent-default"
import { ActivityTracker } from "./ActivityTracker"
import { CookieConsent } from "./CookieConsent"
import { GoogleAnalytics } from "./GoogleAnalytics"
import { HideOnAdmin } from "./HideOnAdmin"
import { TextSize } from "./TextSize"

/** Runs in the page head, before any tag can read the visitor's consent. */
export function ConsentDefault() {
  return isProduction() ? <script dangerouslySetInnerHTML={{ __html: consentDefaultScript() }} /> : null
}

export function EarlyConnections() {
  const hosts = ["https://pagead2.googlesyndication.com"]
  if (process.env.NEXT_PUBLIC_GA_ID) hosts.push("https://www.googletagmanager.com")
  return hosts.map((host) => <link key={host} rel="preconnect" href={host} />)
}

/** Reading size, visit counting, consent and AdSense: the same on ChayanJobs and QuickX. */
export function SiteServices() {
  return (
    <>
      <TextSize />
      <ActivityTracker />
      <Suspense fallback={null}>
        <Tracker />
      </Suspense>
      <HideOnAdmin>
        <CookieConsent />
      </HideOnAdmin>
      {/* Analytics and ads only on the live site, so test traffic never mixes in. */}
      {isProduction() && (
        <Suspense fallback={null}>
          <GoogleAnalytics />
          <AdSenseScript />
        </Suspense>
      )}
    </>
  )
}
