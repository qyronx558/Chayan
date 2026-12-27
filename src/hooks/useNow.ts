import { useEffect, useState } from "react"

const REFRESH_MS = 60_000

/**
 * The current time for countdowns on stored pages. It starts at the moment the page was built,
 * so the first render matches the stored HTML, and moves to the visitor's clock right after.
 */
export function useNow(builtAt: number): number {
  const [now, setNow] = useState(builtAt)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const first = setTimeout(update, 0)
    const timer = setInterval(update, REFRESH_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [])
  return now
}
