"use client"

import { useSyncExternalStore } from "react"
import { todayInIndia, type IsoDay } from "@/lib/tools/age"

const neverChanges = () => () => {}

/** Today in India. Empty while the page is still the prebuilt copy, whose date would be old. */
export function useToday(): IsoDay | "" {
  return useSyncExternalStore(neverChanges, () => todayInIndia(), () => "")
}
