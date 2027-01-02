"use client"

import { useEffect, useRef } from "react"

function scrolledShare(): number {
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement
  const distance = scrollHeight - clientHeight
  return distance > 0 ? scrollTop / distance : 0
}

/** A thin line along the top that fills as the page is read. */
export function ReadingProgress() {
  const line = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const update = () => {
      if (line.current) line.current.style.transform = `scaleX(${scrolledShare()})`
    }
    update()
    window.addEventListener("scroll", update, { passive: true })
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update)
      window.removeEventListener("resize", update)
    }
  }, [])

  return <div ref={line} className="qx-progress" aria-hidden />
}
