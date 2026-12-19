"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { SOCIAL_BAR_ENABLED, SOCIAL_BAR_SCRIPT_URL } from "@/lib/ads/adsterra"
import { canShowAds } from "@/lib/ads/placement"
import { canLoadPartnerAds } from "./partner-ads"

export function SocialBarScript() {
  const pathname = usePathname()

  useEffect(() => {
    if (!SOCIAL_BAR_ENABLED || !canShowAds(pathname) || !canLoadPartnerAds()) return
    if (document.querySelector(`script[src="${SOCIAL_BAR_SCRIPT_URL}"]`)) return

    const script = document.createElement("script")
    script.src = SOCIAL_BAR_SCRIPT_URL
    script.dataset.cfasync = "false"
    document.body.appendChild(script)
  }, [pathname])

  return null
}
