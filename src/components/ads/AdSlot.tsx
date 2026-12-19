"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { adFrameHtml, ADSTERRA_ENABLED, pickAdUnit, type AdFormat, type AdUnit } from "@/lib/ads/adsterra"
import { canShowAds } from "@/lib/ads/placement"
import { cn } from "@/lib/utils"
import { canLoadPartnerAds } from "./partner-ads"

const LOAD_AHEAD = "300px 0px"

/** Space held before the ad arrives, so the page never jumps. Matches pickAdUnit. */
const RESERVED_HEIGHT: Record<AdFormat, string> = {
  strip: "h-[50px] @min-[728px]:h-[90px]",
  box: "h-[250px] @min-[728px]:h-[90px]",
}

/** Blocks surprise redirects of the whole page; a real click still opens the advertiser. */
const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"

interface AdSlotProps {
  format?: AdFormat
  className?: string
}

/** A labelled ad that sizes itself to its space. Renders nothing where ads are not allowed. */
export function AdSlot(props: AdSlotProps) {
  const pathname = usePathname()
  if (!ADSTERRA_ENABLED || !canShowAds(pathname)) return null
  return <LazyAd key={pathname} {...props} />
}

function LazyAd({ format = "strip", className }: AdSlotProps) {
  const ref = useRef<HTMLElement>(null)
  const [unit, setUnit] = useState<AdUnit | null | "waiting">("waiting")

  useEffect(() => {
    const slot = ref.current
    if (!slot) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        setUnit(canLoadPartnerAds() ? pickAdUnit(format, slot.clientWidth) : null)
      },
      { rootMargin: LOAD_AHEAD }
    )
    observer.observe(slot)
    return () => observer.disconnect()
  }, [format])

  if (unit === null) return null

  return (
    <aside ref={ref} data-ad-slot={format} aria-label="Advertisement" className={cn("@container w-full print:hidden", className)}>
      <p className="mb-1 text-center text-[11px] leading-4 text-muted-foreground" aria-hidden>
        Advertisement
      </p>
      <div className={cn("flex justify-center overflow-hidden", RESERVED_HEIGHT[format])}>
        {unit !== "waiting" && (
          <iframe
            title="Advertisement"
            srcDoc={adFrameHtml(unit)}
            width={unit.width}
            height={unit.height}
            sandbox={SANDBOX}
            scrolling="no"
            className="shrink-0 border-0"
          />
        )}
      </div>
    </aside>
  )
}
