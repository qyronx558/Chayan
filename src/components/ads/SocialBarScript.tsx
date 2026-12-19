"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { ADSTERRA_ENABLED } from "@/lib/ads/adsterra"
import { canShowAds } from "@/lib/ads/placement"
import { SOCIAL_BAR_SCRIPT_URL } from "@/lib/ads/settings"
import { canLoadPartnerAds } from "./partner-ads"
import { useAdsSettings } from "./use-ads-settings"

/** The floating Social Bar, when it is switched on in the Ads manager. */
export function SocialBarScript() {
  const pathname = usePathname()
  const { status, settings } = useAdsSettings()
  const isOn = ADSTERRA_ENABLED && status === "ready" && settings.enabled && settings.socialBar

  useEffect(() => {
    if (!isOn || !canShowAds(pathname) || !canLoadPartnerAds()) return
    if (document.querySelector(`script[src="${SOCIAL_BAR_SCRIPT_URL}"]`)) return

    const script = document.createElement("script")
    script.src = SOCIAL_BAR_SCRIPT_URL
    script.dataset.cfasync = "false"
    document.body.appendChild(script)
  }, [isOn, pathname])

  return null
}
