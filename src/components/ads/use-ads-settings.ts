"use client"

import { useSyncExternalStore } from "react"
import { ADSTERRA_ENABLED } from "@/lib/ads/adsterra"
import { DEFAULT_ADS_SETTINGS, type AdsSettings } from "@/lib/ads/settings"

/** Until `ready`, `settings` are the defaults: good enough to hold space, not to load an ad. */
interface AdsState {
  status: "loading" | "ready" | "failed"
  settings: AdsSettings
}

const INITIAL: AdsState = { status: "loading", settings: DEFAULT_ADS_SETTINGS }

let state = INITIAL
let requested = false
const listeners = new Set<() => void>()

async function load() {
  try {
    const response = await fetch("/api/ads/settings")
    if (!response.ok) throw new Error(`Ad settings: HTTP ${response.status}`)
    state = { status: "ready", settings: await response.json() }
  } catch {
    // Without the saved choices, showing no ad is safer than showing one that was turned off.
    state = { ...state, status: "failed" }
  }
  listeners.forEach((notify) => notify())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (ADSTERRA_ENABLED && !requested) {
    requested = true
    void load()
  }
  return () => void listeners.delete(listener)
}

/** The choices saved in the Ads manager, fetched once per visit. */
export function useAdsSettings(): AdsState {
  return useSyncExternalStore(subscribe, () => state, () => INITIAL)
}
