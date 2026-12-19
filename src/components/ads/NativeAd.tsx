"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { ADSTERRA_ENABLED, nativeFrameHtml } from "@/lib/ads/adsterra"
import { canShowAds } from "@/lib/ads/placement"
import { cn } from "@/lib/utils"
import { AD_SANDBOX, canLoadPartnerAds, onceNearViewport } from "./partner-ads"

/** Space held until the real height is known. */
const RESERVED_HEIGHT = 250
const GIVE_UP_AFTER_MS = 10_000

interface NativeAdProps {
  /** "card" sits in the page flow; "plain" has no card around it, for narrow columns. */
  variant?: "card" | "plain"
  className?: string
}

/** Labelled sponsored cards. Adsterra allows one visible copy per page. */
export function NativeAd(props: NativeAdProps) {
  const pathname = usePathname()
  if (!ADSTERRA_ENABLED || !canShowAds(pathname)) return null
  return <LazyNativeAd key={pathname} {...props} />
}

function LazyNativeAd({ variant = "card", className }: NativeAdProps) {
  const ref = useRef<HTMLElement>(null)
  const [status, setStatus] = useState<"waiting" | "loading" | "hidden">("waiting")

  useEffect(() => {
    if (!ref.current) return
    return onceNearViewport(ref.current, () => setStatus(canLoadPartnerAds() ? "loading" : "hidden"))
  }, [])

  if (status === "hidden") return null

  return (
    <aside ref={ref} data-ad-slot="native" aria-label="Advertisement" className={cn("print:hidden", variant === "card" && "cj-card p-4 sm:p-5", className)}>
      <p className="mb-3 text-sm font-semibold text-muted-foreground" aria-hidden>
        Advertisement
      </p>
      {status === "loading" ? <NativeFrame onEmpty={() => setStatus("hidden")} /> : <div style={{ height: RESERVED_HEIGHT }} />}
    </aside>
  )
}

function NativeFrame({ onEmpty }: { onEmpty: () => void }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState<number | null>(null)
  const [body, setBody] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!body) return
    const observer = new ResizeObserver(() => {
      const contentHeight = Math.ceil(body.getBoundingClientRect().height)
      if (contentHeight > 0) setHeight(contentHeight)
    })
    observer.observe(body)
    return () => observer.disconnect()
  }, [body])

  // No ad to show, or an ad blocker: remove the empty card.
  useEffect(() => {
    if (height !== null) return
    const timer = setTimeout(onEmpty, GIVE_UP_AFTER_MS)
    return () => clearTimeout(timer)
  }, [height, onEmpty])

  return (
    <iframe
      ref={ref}
      title="Advertisement"
      srcDoc={nativeFrameHtml()}
      onLoad={() => setBody(ref.current?.contentDocument?.body ?? null)}
      sandbox={AD_SANDBOX}
      scrolling="no"
      style={{ height: height ?? RESERVED_HEIGHT }}
      className="block w-full rounded-lg border-0"
    />
  )
}
