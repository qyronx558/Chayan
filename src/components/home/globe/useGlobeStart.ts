"use client"

import { useEffect } from "react"

const DESKTOP = "(min-width: 1024px) and (hover: hover) and (pointer: fine)"
const FIRST_SIGNS = ["pointermove", "keydown", "scroll"] as const

function savesData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return connection?.saveData === true
}

/**
 * Starts the globe by itself on computers, once a person moves or types and the
 * page has settled. Phones and crawlers never download it unasked.
 */
export function useGlobeStart(start: () => void) {
  useEffect(() => {
    if (!window.matchMedia(DESKTOP).matches || savesData()) return
    let idle: number | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const stopListening = () => FIRST_SIGNS.forEach((sign) => window.removeEventListener(sign, onFirstSign))
    const onFirstSign = () => {
      stopListening()
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(start, { timeout: 3000 })
      else timer = setTimeout(start, 500)
    }
    FIRST_SIGNS.forEach((sign) => window.addEventListener(sign, onFirstSign, { passive: true }))
    return () => {
      stopListening()
      if (idle !== undefined) window.cancelIdleCallback(idle)
      clearTimeout(timer)
    }
  }, [start])
}
