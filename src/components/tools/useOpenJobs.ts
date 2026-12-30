"use client"

import { useCallback, useEffect, useState } from "react"
import type { OpenJob } from "@/lib/tools/match-jobs"

export type OpenJobsState = { status: "loading" } | { status: "failed" } | { status: "ready"; jobs: OpenJob[] }

/** Every open job, the same list for each visitor. Nothing about the visitor is sent. */
export function useOpenJobs() {
  const [state, setState] = useState<OpenJobsState>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    fetch("/api/tools/open-jobs", { signal: request.signal })
      .then(async (response) => {
        const json = await response.json()
        if (!response.ok || !json.success) throw new Error("Open jobs are unavailable")
        setState({ status: "ready", jobs: json.data })
      })
      .catch(() => {
        if (!request.signal.aborted) setState({ status: "failed" })
      })
    return () => request.abort()
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: "loading" })
    setAttempt((count) => count + 1)
  }, [])

  return { state, retry }
}
