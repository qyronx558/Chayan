"use client"

import { useEffect, useState } from "react"
import { useDeviceValue } from "@/hooks/useDeviceValue"
import { countUnseen } from "@/lib/unseen-notices"

const SEEN_KEY = "cj-notices-seen"
const CACHE_KEY = "cj-notices-latest"
const REFRESH_MS = 5 * 60_000

interface LatestNotices {
  fetchedAt: number
  dates: string[]
}

function readCache(): LatestNotices | null {
  try {
    return JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? "null")
  } catch {
    return null
  }
}

async function loadLatestDates(): Promise<string[]> {
  const cached = readCache()
  if (cached && Date.now() - cached.fetchedAt < REFRESH_MS) return cached.dates

  const response = await fetch("/api/notifications?limit=10")
  if (!response.ok) throw new Error(`Could not load notifications: HTTP ${response.status}`)
  const { data } = await response.json()
  const dates = data.map((notice: { createdAt: string }) => notice.createdAt)
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ fetchedAt: Date.now(), dates } satisfies LatestNotices))
  } catch {
    // Storage is blocked: the next page asks again.
  }
  return dates
}

/** How many public notifications this browser has not opened yet. The answer is shared through the CDN. */
export function useUnseenNotices(isEnabled: boolean): number {
  const [seenUntil] = useDeviceValue(SEEN_KEY)
  const [dates, setDates] = useState<string[]>([])

  useEffect(() => {
    if (!isEnabled) return
    const refresh = () => {
      if (document.visibilityState !== "visible") return
      loadLatestDates().then(setDates).catch((error) => console.warn("[notifications]", error))
    }
    refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [isEnabled])

  return countUnseen(dates, seenUntil)
}

/** Remembers that the visitor saw every notification up to this one. */
export function useMarkNoticesSeen(newestDate: string | undefined) {
  const [seenUntil, setSeenUntil] = useDeviceValue(SEEN_KEY)
  useEffect(() => {
    if (newestDate && newestDate > seenUntil) setSeenUntil(newestDate)
  }, [newestDate, seenUntil, setSeenUntil])
}
