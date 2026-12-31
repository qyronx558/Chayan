"use client"

import { useEffect, useRef, type RefObject } from "react"

type ZoomDirection = "in" | "out"

function zoomDirection(event: KeyboardEvent): ZoomDirection | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  if (event.key === " ") return event.shiftKey ? "out" : "in"
  if (event.key === "+" || event.key === "=") return "in"
  return event.key === "-" ? "out" : null
}

/** The globe is selected, or the mouse is on it and no other control is in use by keyboard. */
function isAimedAt(globe: HTMLElement): boolean {
  const focused = document.activeElement
  if (focused && globe.contains(focused) && focused.tagName === "CANVAS") return true
  return globe.matches(":hover") && !focused?.matches(":focus-visible")
}

/** Space zooms in and Shift + Space zooms out; + and − work too. Elsewhere on the page the keys do what they always do. */
export function useKeyboardZoom(globeRef: RefObject<HTMLElement | null>, isRunning: boolean, zoom: (direction: ZoomDirection) => void) {
  const zoomRef = useRef(zoom)
  useEffect(() => {
    zoomRef.current = zoom
  })

  useEffect(() => {
    if (!isRunning) return
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = zoomDirection(event)
      if (!direction || !globeRef.current || !isAimedAt(globeRef.current)) return
      event.preventDefault()
      zoomRef.current(direction)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [globeRef, isRunning])
}
