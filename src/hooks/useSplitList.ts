"use client"

import { useCallback, useEffect, useState } from "react"

/**
 * List beside a preview on wide screens. The selected item is kept by slug, so
 * it can live in the URL. The j and k keys move through the list.
 */
export function useSplitList<T extends { id: string; slug: string }>(items: T[], initialSlug: string, rowId: (item: T) => string) {
  const [splitView, setSplitView] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState(initialSlug)

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)")
    const sync = () => setSplitView(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  const selected = splitView ? items.find((item) => item.slug === selectedSlug) ?? items[0] : undefined

  /** Returns false when there is no preview, so the link should navigate. */
  const select = useCallback(
    (item: T) => {
      if (!splitView) return false
      setSelectedSlug(item.slug)
      return true
    },
    [splitView]
  )

  useEffect(() => {
    if (!splitView) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (e.key !== "j" && e.key !== "k") return
      const i = items.findIndex((item) => item.slug === selected?.slug)
      const next = items[Math.min(items.length - 1, Math.max(0, i + (e.key === "j" ? 1 : -1)))]
      if (!next) return
      e.preventDefault()
      setSelectedSlug(next.slug)
      document.getElementById(rowId(next))?.scrollIntoView({ block: "nearest" })
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [splitView, items, selected?.slug, rowId])

  return { splitView, selected, select, selectedSlug: splitView ? selectedSlug : "" }
}
