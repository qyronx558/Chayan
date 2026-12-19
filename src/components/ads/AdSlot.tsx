"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react"
import { usePathname } from "next/navigation"
import { ADSTERRA_ENABLED } from "@/lib/ads/adsterra"
import { deviceFor, type Device, type Position } from "@/lib/ads/catalog"
import { bannerFrameHtml } from "@/lib/ads/frames"
import { canShowAds } from "@/lib/ads/placement"
import { findUnit, fitUnit, OFF, placementFor, type AdsSettings, type AdUnit, type BannerUnit, type Placement } from "@/lib/ads/settings"
import { cn } from "@/lib/utils"
import { NativeFrame } from "./NativeFrame"
import { AD_SANDBOX, canLoadPartnerAds, onceNearViewport } from "./partner-ads"
import { useAdsSettings } from "./use-ads-settings"

const NATIVE_RESERVED_HEIGHT = 250

/** Breakpoints match deviceFor in lib/ads/catalog. */
const HIDDEN_ON: Record<Device, string> = {
  wide: "min-[1520px]:hidden",
  laptop: "lg:max-[1520px]:hidden",
  phone: "max-lg:hidden",
}
const RESERVED_HEIGHT = "h-(--ad-phone) lg:h-(--ad-laptop) min-[1520px]:h-(--ad-wide)"

interface AdSlotProps {
  position: Position
  className?: string
}

/** A labelled ad. What it shows on each page and device is chosen in Admin → Ads manager. */
export function AdSlot(props: AdSlotProps) {
  const pathname = usePathname()
  if (!ADSTERRA_ENABLED || !canShowAds(pathname)) return null
  return <ManagedAd key={pathname} pathname={pathname} {...props} />
}

function ManagedAd({ pathname, position, className }: AdSlotProps & { pathname: string }) {
  const { status, settings } = useAdsSettings()
  const placement = placementFor(settings, pathname, position)
  if (status === "failed" || !placement) return null
  return <LazyAd placement={placement} settings={settings} ready={status === "ready"} className={className} />
}

interface LazyAdProps {
  placement: Placement
  settings: AdsSettings
  ready: boolean
  className?: string
}

interface Space {
  device: Device
  width: number
}

function reservedHeights(placement: Placement, settings: AdsSettings): CSSProperties {
  const heightOn = (device: Device) => {
    const unit = findUnit(settings, placement[device])
    return `${unit?.type === "banner" ? unit.height : NATIVE_RESERVED_HEIGHT}px`
  }
  return { "--ad-wide": heightOn("wide"), "--ad-laptop": heightOn("laptop"), "--ad-phone": heightOn("phone") } as CSSProperties
}

function LazyAd({ placement, settings, ready, className }: LazyAdProps) {
  const ref = useRef<HTMLElement>(null)
  const [space, setSpace] = useState<Space | null>(null)
  const [blocked, setBlocked] = useState(false)
  const hide = useCallback(() => setBlocked(true), [])

  useEffect(() => {
    const slot = ref.current
    if (!slot) return
    return onceNearViewport(slot, () => {
      if (canLoadPartnerAds()) setSpace({ device: deviceFor(window.innerWidth), width: slot.clientWidth })
      else setBlocked(true)
    })
  }, [])

  const chosen = ready && space ? findUnit(settings, placement[space.device]) : null
  const unit = chosen && space ? fitUnit(chosen, space.width, settings.units) : null
  if (blocked || (ready && space && !unit)) return null

  const hiddenOn = (Object.keys(HIDDEN_ON) as Device[]).filter((device) => placement[device] === OFF).map((device) => HIDDEN_ON[device])

  return (
    <aside ref={ref} data-ad-slot={unit?.type ?? "waiting"} aria-label="Advertisement" className={cn("w-full print:hidden", className, hiddenOn)}>
      <p className="mb-1 text-center text-[11px] leading-4 text-muted-foreground" aria-hidden>
        Advertisement
      </p>
      {unit ? <Ad unit={unit} onEmpty={hide} /> : <div className={RESERVED_HEIGHT} style={reservedHeights(placement, settings)} />}
    </aside>
  )
}

function Ad({ unit, onEmpty }: { unit: AdUnit; onEmpty: () => void }) {
  if (unit.type === "banner") return <BannerFrame unit={unit} />
  return (
    <div className="mx-auto max-w-6xl">
      <NativeFrame unit={unit} reservedHeight={NATIVE_RESERVED_HEIGHT} onEmpty={onEmpty} />
    </div>
  )
}

function BannerFrame({ unit }: { unit: BannerUnit }) {
  return (
    <iframe
      title="Advertisement"
      srcDoc={bannerFrameHtml(unit)}
      width={unit.width}
      height={unit.height}
      sandbox={AD_SANDBOX}
      scrolling="no"
      className="mx-auto block border-0"
    />
  )
}
