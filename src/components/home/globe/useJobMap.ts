"use client"

import { useEffect, useState } from "react"
import type { JobMapData, MapMode, MapPlace } from "@/lib/job-map/types"

type Places = Record<MapMode, MapPlace[]>
type JobMapState = { status: "waiting" | "failed"; places: null } | { status: "ready"; places: Places }

async function loadPlaces(signal: AbortSignal): Promise<Places> {
  const [response, { mapPlaces }] = await Promise.all([fetch("/api/jobs/map", { signal }), import("@/lib/job-map/places")])
  const json = await response.json()
  if (!response.ok || !json.success) throw new Error("The job map did not load")
  const data = json.data as JobMapData
  return { private: mapPlaces(data, "private"), government: mapPlaces(data, "government") }
}

/**
 * Loads the job counts once the globe starts. The address carries no data
 * version, so every visitor shares the CDN's copy.
 */
export function useJobMap(isStarted: boolean): JobMapState & { retry: () => void } {
  const [state, setState] = useState<JobMapState>({ status: "waiting", places: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isStarted) return
    const controller = new AbortController()
    loadPlaces(controller.signal)
      .then((places) => {
        if (!controller.signal.aborted) setState({ status: "ready", places })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "failed", places: null })
      })
    return () => controller.abort()
  }, [isStarted, attempt])

  const retry = () => {
    setState({ status: "waiting", places: null })
    setAttempt((count) => count + 1)
  }
  return { ...state, retry }
}
