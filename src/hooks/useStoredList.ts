"use client"

import { useCallback, useSyncExternalStore } from "react"
import type { z } from "zod"

const EMPTY: never[] = []
const cache = new Map<string, { raw: string | null; items: unknown[] }>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function read<T>(key: string, schema: z.ZodType<T[]>): T[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    // Storage is blocked: there is no list.
  }
  const cached = cache.get(key)
  if (cached && cached.raw === raw) return cached.items as T[]
  const parsed = schema.safeParse(raw ? safeJson(raw) : [])
  const items = parsed.success ? parsed.data : []
  cache.set(key, { raw, items })
  return items
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return []
  }
}

/** A short list kept on this device only. */
export function useStoredList<T>(key: string, schema: z.ZodType<T[]>): [T[], (items: T[]) => void] {
  const items = useSyncExternalStore(subscribe, () => read(key, schema), () => EMPTY as T[])
  const save = useCallback((next: T[]) => {
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
    } catch {
      // Storage is blocked: nothing is kept.
    }
    listeners.forEach((listener) => listener())
  }, [key])
  return [items, save]
}
