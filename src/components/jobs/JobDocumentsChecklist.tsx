"use client"

import { useEffect, useMemo, useState } from "react"
import { RotateCcw } from "lucide-react"
import { CheckRow } from "@/components/jobs/job-ui"
import { stepify } from "@/lib/job-insights"
import { containsHtml, stripHtmlToText } from "@/lib/blog-prose"
import { RichTextView } from "@/components/shared/RichTextView"

interface Props {
 jobId: string
 documentsRequired: string | null
}

export function JobDocumentsChecklist({ jobId, documentsRequired }: Props) {
 const docs = useMemo(() => {
  if (!documentsRequired) return []
  if (containsHtml(documentsRequired)) {
   // Rich HTML: split on list items / line breaks without inventing items
   const text = stripHtmlToText(documentsRequired)
   return stepify(text).slice(0, 12)
  }
  return stepify(documentsRequired).slice(0, 12)
 }, [documentsRequired])

 const storageKey = `job-docs:${jobId}`
 // Lazy init from device storage - no setState-in-effect, no cascading renders.
 // Parent remounts per job via key={jobId}, so initializer runs fresh for each job.
 const [checked, setChecked] = useState<boolean[]>(() => {
  const empty = new Array(docs.length).fill(false)
  try {
   if (typeof window === "undefined") return empty
   const raw = window.localStorage.getItem(storageKey)
   if (!raw) return empty
   const parsed = JSON.parse(raw) as boolean[]
   if (Array.isArray(parsed) && parsed.length === docs.length) return parsed
   return empty
  } catch {
   return empty
  }
 })

 // Persist ticks to this device only.
 useEffect(() => {
  if (checked.length !== docs.length) return
  try {
   localStorage.setItem(storageKey, JSON.stringify(checked))
  } catch {
   // private mode etc.
  }
 }, [checked, docs.length, storageKey])

 if (!documentsRequired) return null
 // If only one free-text line (not a list), render as before - checklist adds no value.
 if (docs.length <= 1) {
  return containsHtml(documentsRequired) ? (
   <RichTextView html={documentsRequired} />
  ) : (
   <div className="whitespace-pre-line text-sm text-foreground">{documentsRequired}</div>
  )
 }

 const safe = checked.length === docs.length ? checked : new Array(docs.length).fill(false)
 const done = safe.filter(Boolean).length
 const pct = docs.length > 0 ? Math.round((done / docs.length) * 100) : 0

 const toggle = (i: number) => setChecked((c) => {
  const base = c.length === docs.length ? c : new Array(docs.length).fill(false)
  return base.map((v, idx) => (idx === i ? !v : v))
 })
 const reset = () => setChecked(new Array(docs.length).fill(false))

 return (
  <div>
   <div className="mb-3 flex items-center gap-3">
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--cj-surface-2)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Documents ready">
     <div className="h-full rounded-full bg-ap-good transition-all" style={{ width: `${pct}%` }} />
    </div>
    <span className="text-sm font-semibold tabular-nums text-foreground">{done === docs.length ? "All ready" : `${done} of ${docs.length} ready`}</span>
    {done > 0 ? (
     <button type="button" onClick={reset} className="cj-link min-h-9 !text-[13px] text-muted-foreground">
      <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
     </button>
    ) : null}
   </div>
   <ul className="grid gap-x-10 sm:grid-cols-2">
    {docs.map((doc, i) => (
     <li key={i} className="min-w-0">
      <CheckRow checked={safe[i] === true} onToggle={() => toggle(i)}>{doc}</CheckRow>
     </li>
    ))}
   </ul>
   <p className="cj-small mt-3 text-muted-foreground">Tick what you have ready. Saved on this device.</p>
  </div>
 )
}
