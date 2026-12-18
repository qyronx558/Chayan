"use client"

import { useCallback, useSyncExternalStore } from "react"

const CHANGE_EVENT = "cj-device-value-change"

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

/**
 * Text kept in this browser's storage. Every component using the same key stays
 * in step, also across tabs. An empty value removes the key.
 */
export function useDeviceValue(key: string) {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) ?? ""
      } catch {
        return ""
      }
    },
    () => ""
  )

  const setValue = useCallback(
    (next: string) => {
      try {
        if (next) localStorage.setItem(key, next)
        else localStorage.removeItem(key)
      } catch {
        // Storage is blocked: the value simply does not stick.
      }
      window.dispatchEvent(new Event(CHANGE_EVENT))
    },
    [key]
  )

  return [value, setValue] as const
}
