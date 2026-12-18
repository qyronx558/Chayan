"use client"

import { useEffect, useMemo, useState } from "react"
import { Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { CheckRow } from "@/components/jobs/job-ui"

interface Props {
 storageKey: string
 items: string[]
}

/** Syllabus topics as a study tracker: search, tick, progress - saved on this device only. */
export function TopicChecklist({ storageKey, items }: Props) {
 const key = `topics:${storageKey}`
 const [done, setDone] = useState<Set<number>>(new Set())
 const [q, setQ] = useState("")

 useEffect(() => {
  try {
   const raw = window.localStorage.getItem(key)
   const arr = raw ? (JSON.parse(raw) as number[]) : []
   if (Array.isArray(arr)) setDone(new Set(arr.filter((n) => n >= 0 && n < items.length)))
  } catch {
   // storage unavailable
  }
 }, [key, items.length])

 const toggle = (i: number) => {
  setDone((prev) => {
   const next = new Set(prev)
   if (next.has(i)) next.delete(i)
   else next.add(i)
   try {
    window.localStorage.setItem(key, JSON.stringify([...next]))
   } catch {
    // ignore
   }
   return next
  })
 }

 const visible = useMemo(() => {
  const needle = q.trim().toLowerCase()
  return items.map((text, i) => ({ text, i })).filter((x) => !needle || x.text.toLowerCase().includes(needle))
 }, [items, q])

 const pct = items.length ? Math.round((done.size / items.length) * 100) : 0

 return (
  <div>
   <div className="mb-3 flex flex-wrap items-end gap-x-6 gap-y-4">
    <div className="min-w-[10rem] flex-1">
     <p className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{done.size === items.length ? "All topics done" : `${done.size} of ${items.length} topics done`}</span>
      <span className="font-semibold tabular-nums text-foreground">{pct}%</span>
     </p>
     <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--cj-surface-2)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Syllabus covered">
      <div className="h-full rounded-full bg-ap-good transition-[width]" style={{ width: `${pct}%` }} />
     </div>
    </div>
    {items.length > 8 && (
     <label className="relative w-full sm:w-56">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a topic" aria-label="Find a topic" className="cj-field !pl-10" />
     </label>
    )}
   </div>
   <ul className={cn("gap-x-10", items.length > 8 && "sm:columns-2")}>
    {visible.map(({ text, i }) => (
     <li key={i} className="break-inside-avoid px-3">
      <CheckRow checked={done.has(i)} onToggle={() => toggle(i)}>
       {text}
      </CheckRow>
     </li>
    ))}
    {visible.length === 0 && <li className="py-4 text-muted-foreground">No topic matches “{q.trim()}”.</li>}
   </ul>
   <p className="cj-small mt-3 text-muted-foreground">Ticks are saved on this device.</p>
  </div>
 )
}
