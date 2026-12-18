"use client"

import { useSyncExternalStore } from "react"
import { DaysLeftPill } from "@/components/home/landing/shared"

const subscribe = () => () => {}

/** Days-left pill for cached pages: drawn in the browser, so it never shows the count of the day the page was built. */
export function LiveDaysLeft({ date }: { date: string | null }) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false)
  return inBrowser ? <DaysLeftPill date={date} /> : null
}
