"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { ADSENSE_PUBLISHER_ID, ADSENSE_SCRIPT_URL } from "@/lib/ads/config"
import { canShowAds, documentBlocksAds } from "@/lib/ads/placement"

export function AdSenseScript() {
  const pathname = usePathname()

  useEffect(() => {
    if (!canShowAds(pathname) || documentBlocksAds(document)) return
    const selector = `script[data-adsense-client="${ADSENSE_PUBLISHER_ID}"]`
    if (document.head.querySelector(selector)) return

    const script = document.createElement("script")
    script.async = true
    script.src = ADSENSE_SCRIPT_URL
    script.crossOrigin = "anonymous"
    script.dataset.adsenseClient = ADSENSE_PUBLISHER_ID
    document.head.appendChild(script)
  }, [pathname])

  return null
}
