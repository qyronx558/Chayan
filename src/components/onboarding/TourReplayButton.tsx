"use client"

import { Compass } from "lucide-react"
import { OPEN_TOUR_EVENT } from "./tour-events"

/** Opens the product tour over the current page. */
export function TourReplayButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_TOUR_EVENT))}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border border-current/30 px-3.5 text-xs font-semibold opacity-90 transition-opacity hover:opacity-100 ${className}`}
    >
      <Compass className="h-3.5 w-3.5" aria-hidden />
      Take a quick tour
    </button>
  )
}
