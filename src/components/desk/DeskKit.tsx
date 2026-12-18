"use client"

import "@/app/home.css"
import type { CSSProperties } from "react"
import { cn } from "@/lib/utils"

/*
 * Shared paper pieces for the about and eligibility pages.
 * Decoration only: nothing here fetches or decides anything.
 */

const TICK_PATH = "M3 13.5 C 5.5 15, 8 18, 10 21 C 13 13, 18 7, 25 2.5"

export const paperShadow = "0 1px 2px rgb(60 40 10 / .08), 0 16px 28px -22px rgb(60 40 10 / .55)"

export function HandTick({ className, draw = true }: { className?: string; draw?: boolean }) {
  return (
    <svg viewBox="0 0 28 24" className={className} fill="none" aria-hidden>
      <path
        className={draw ? "hs-draw" : undefined}
        style={draw ? ({ ["--len" as string]: 40, animationDuration: ".35s" } as CSSProperties) : undefined}
        d={TICK_PATH}
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** A loop drawn round something with a pen, never quite closed. */
export function PenLoop({ className, color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 100 34" preserveAspectRatio="none" className={cn("pointer-events-none absolute overflow-visible", className)} aria-hidden>
      <path
        d="M54 3 C 82 2, 98 9, 96 18 C 94 28, 70 32, 48 31 C 22 31, 3 26, 3 17 C 3 8, 22 3, 44 3 C 56 3, 64 4, 70 6"
        fill="none"
        stroke={color}
        strokeWidth="1.7"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export function Tape({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <span
      className={cn("absolute h-6 w-20", className)}
      style={{ background: "color-mix(in oklch, var(--hs-surface) 62%, transparent)", boxShadow: "0 1px 2px rgb(0 0 0 / .1)", ...style }}
      aria-hidden
    />
  )
}
