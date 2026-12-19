"use client"

import { useEffect, useRef, useState } from "react"
import { nativeFrameHtml } from "@/lib/ads/frames"
import type { NativeUnit } from "@/lib/ads/settings"
import { AD_SANDBOX } from "./partner-ads"

const GIVE_UP_AFTER_MS = 10_000

interface NativeFrameProps {
  unit: NativeUnit
  /** Space held until the real height is known. */
  reservedHeight: number
  /** Called when no ad arrives, or an ad blocker stops it. */
  onEmpty: () => void
}

export function NativeFrame({ unit, reservedHeight, onEmpty }: NativeFrameProps) {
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

  useEffect(() => {
    if (height !== null) return
    const timer = setTimeout(onEmpty, GIVE_UP_AFTER_MS)
    return () => clearTimeout(timer)
  }, [height, onEmpty])

  return (
    <iframe
      ref={ref}
      title="Advertisement"
      srcDoc={nativeFrameHtml(unit)}
      onLoad={() => setBody(ref.current?.contentDocument?.body ?? null)}
      sandbox={AD_SANDBOX}
      scrolling="no"
      style={{ height: height ?? reservedHeight }}
      className="block w-full rounded-lg border-0"
    />
  )
}
