"use client"

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react"

const REFRESH_EVERY = 60000

export interface AccountList<T> {
  /** null until the first answer arrives. */
  items: T[] | null
  failed: boolean
  setItems: Dispatch<SetStateAction<T[] | null>>
  reload: () => Promise<void>
}

/**
 * A list that belongs to the signed-in member. It stays current while the page
 * is open: on return to the tab, and once a minute as a backstop. A refresh that
 * fails keeps what is already on screen.
 */
export function useAccountList<T>(load: () => Promise<T[]>, enabled: boolean): AccountList<T> {
  const [items, setItems] = useState<T[] | null>(null)
  const [failed, setFailed] = useState(false)

  const reload = useCallback(
    () =>
      load().then(
        (next) => {
          setItems(next)
          setFailed(false)
        },
        () => setFailed(true)
      ),
    [load]
  )

  useEffect(() => {
    if (!enabled) return
    const refresh = () => {
      if (document.visibilityState === "visible") void reload()
    }
    void reload()
    const interval = window.setInterval(refresh, REFRESH_EVERY)
    document.addEventListener("visibilitychange", refresh)
    window.addEventListener("focus", refresh)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", refresh)
      window.removeEventListener("focus", refresh)
    }
  }, [enabled, reload])

  return { items, failed, setItems, reload }
}

/** Reads one JSON list; anything but a successful answer is an error. */
export async function fetchList<T>(url: string): Promise<T[]> {
  const res = await fetch(url)
  const json = await res.json()
  if (!res.ok || !json.success || !Array.isArray(json.data)) throw new Error("List not loaded")
  return json.data as T[]
}
