"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { quickxLinkProps } from "@/lib/quickx/brand"
import { cn } from "@/lib/utils"
import { useDataVersion, withDataVersion } from "@/components/providers/DataVersion"
import { daysLeft } from "@/components/home/HomeJobRow"

type Raw = Record<string, unknown>

/** Fetches a `{ success, data }` list endpoint once. `null` while loading, `[]` on failure. */
export function useFeed<T>(url: string, map: (raw: Raw) => T): T[] | null {
  const dataVersion = useDataVersion()
  const [items, setItems] = useState<T[] | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(withDataVersion(url, dataVersion))
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return
        setItems(json.success && Array.isArray(json.data) ? (json.data as Raw[]).map(map) : [])
      })
      .catch(() => {
        if (!cancelled) setItems([])
      })
    return () => {
      cancelled = true
    }
    // `map` is a module-level function at every call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, dataVersion])

  return items
}

export function SectionHeader({
  title,
  subtitle,
  href,
  linkLabel = "View all",
  className,
}: {
  title: string
  subtitle?: string
  href?: string
  linkLabel?: string
  className?: string
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2", className)}>
      <div className="min-w-0">
        <h2 className="cj-h2 text-foreground">{title}</h2>
        {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} {...quickxLinkProps(href)} className="cj-link group">
          {linkLabel}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
    </div>
  )
}

/** "12 days left" as a quiet pill; the last three days switch to the accent. */
export function DaysLeftPill({ date }: { date?: string | null }) {
  const d = daysLeft(date)
  if (d === null) return null
  const label = d < 0 ? "Closed" : d === 0 ? "Last day" : d === 1 ? "1 day left" : `${d} days left`
  return <span className={cn("cj-badge shrink-0", d >= 0 && d <= 3 && "cj-badge-urgent")}>{label}</span>
}

export function RowSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-1">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-2 px-3 py-3">
          <span className="cj-skel block h-4 w-3/4" />
          <span className="cj-skel block h-3 w-1/3" />
        </div>
      ))}
    </div>
  )
}

export function EmptyRow({ text, href, linkLabel }: { text: string; href: string; linkLabel: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-muted-foreground">{text}</p>
      <Link href={href} className="cj-link">
        {linkLabel}
      </Link>
    </div>
  )
}
