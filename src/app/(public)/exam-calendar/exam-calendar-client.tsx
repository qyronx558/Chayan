"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import Link from "next/link"
import { CalendarX2, ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ListSearchBar } from "@/components/listing/ListFilters"
import { ListMessage } from "@/components/listing/ListMessage"
import { CALENDAR_KIND } from "@/components/updates/kinds"
import { CALENDAR_TYPE_STYLES, type CalendarEvent, type CalendarEventType } from "@/lib/calendar"
import { cleanTitle } from "@/lib/card-helpers"
import { monthLabel, toMonthKey, getMonthMatrix, toDayKey, humanizeKey } from "@/lib/dates"
import { cn, formatDate } from "@/lib/utils"

const FILTERS: { label: string; value: string; tint?: string }[] = [
 { label: "All", value: "" },
 { label: "Last dates", value: "last_date", tint: CALENDAR_KIND.last_date.tint },
 { label: "Exams", value: "exam", tint: CALENDAR_KIND.exam.tint },
 { label: "Admit cards", value: "admit_card", tint: CALENDAR_KIND.admit_card.tint },
 { label: "Results", value: "result", tint: CALENDAR_KIND.result.tint },
 { label: "Admissions", value: "admission", tint: CALENDAR_KIND.admission_last.tint },
]

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
/** Entries written inside a day of the grid; the rest are one tap away. */
const MAX_IN_CELL = 3

function shiftMonth(month: string, delta: number): string {
 const [y, m] = month.split("-").map((v) => parseInt(v, 10))
 const d = new Date(Date.UTC(y, m - 1 + delta, 1))
 return toMonthKey(d)
}

function dayNumber(dayKey: string): number {
 return new Date(`${dayKey}T12:00:00`).getDate()
}

function weekdayName(dayKey: string): string {
 return new Date(`${dayKey}T12:00:00`).toLocaleDateString("en-IN", { weekday: "long" })
}

function daysUntil(dateIso: string): number {
 const now = new Date()
 const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
 const d = new Date(dateIso)
 const b = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
 return Math.round((b - a) / 86400000)
}

export function ExamCalendarClient() {
 const [month, setMonth] = useState(() => toMonthKey(new Date()))
 const [type, setType] = useState("")
 const [query, setQuery] = useState("")
 const [events, setEvents] = useState<CalendarEvent[]>([])
 const [loading, setLoading] = useState(true)
 const [error, setError] = useState("")
 const [selectedDay, setSelectedDay] = useState<string | null>(null)
 const [dialogDay, setDialogDay] = useState<string | null>(null)
 const [urlReady, setUrlReady] = useState(false)

 // Read shareable state from URL once (no framework navigation needed).
 useEffect(() => {
  try {
   const params = new URLSearchParams(window.location.search)
   const m = params.get("month")
   const t = params.get("type")
   const q = params.get("q")
   const day = params.get("day")
   if (m && /^\d{4}-\d{2}$/.test(m)) setMonth(m)
   if (t !== null) setType(t)
   if (q !== null) setQuery(q.slice(0, 80))
   if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) setSelectedDay(day)
  } catch {
   // ignore malformed URLs
  } finally {
   setUrlReady(true)
  }
 }, [])

 // Keep URL shareable without triggering navigation.
 useEffect(() => {
  if (!urlReady) return
  try {
   const params = new URLSearchParams()
   params.set("month", month)
   if (type) params.set("type", type)
   if (query.trim()) params.set("q", query.trim())
   if (selectedDay) params.set("day", selectedDay)
   window.history.replaceState(null, "", `/exam-calendar?${params.toString()}`)
  } catch {
   // clipboard/share still works via visible state
  }
 }, [month, type, query, selectedDay, urlReady])

 const fetchEvents = useCallback(async (m: string, t: string) => {
  setLoading(true)
  setError("")
  try {
   const params = new URLSearchParams()
   params.set("month", m)
   if (t) params.set("type", t)
   const res = await fetch(`/api/exam-calendar?${params}`)
   const json = await res.json()
   if (json.success) setEvents(json.data)
   else setError(json.error || "Failed to load calendar")
  } catch {
   setError("Failed to load calendar. Please try again.")
  } finally {
   setLoading(false)
  }
 }, [])

 useEffect(() => {
  fetchEvents(month, type)
 }, [fetchEvents, month, type])

 // Drop the selected day when it no longer belongs to the view.
 useEffect(() => {
  setSelectedDay((prev) => (prev && !prev.startsWith(month) ? null : prev))
 }, [month])

 const filteredEvents = useMemo(() => {
  const q = query.trim().toLowerCase()
  if (!q) return events
  return events.filter((e) =>
   `${e.title} ${e.department} ${e.label}`.toLowerCase().includes(q)
  )
 }, [events, query])

 const typeCounts = useMemo(() => {
  const counts = new Map<string, number>()
  for (const e of events) {
   const key = e.type.startsWith("admission") ? "admission" : e.type
   counts.set(key, (counts.get(key) || 0) + 1)
  }
  return counts
 }, [events])

 const eventsByDay = useMemo(() => {
  const map = new Map<string, CalendarEvent[]>()
  for (const e of filteredEvents) {
   const key = toDayKey(e.date)
   const list = map.get(key) || []
   list.push(e)
   map.set(key, list)
  }
  for (const list of map.values()) {
   list.sort((a, b) => {
    const order: Record<CalendarEventType, number> = {
     last_date: 0,
     exam: 1,
     admit_card: 2,
     result: 3,
     admission_last: 4,
     admission_begin: 5,
    }
    return order[a.type] - order[b.type] || a.title.localeCompare(b.title)
   })
  }
  return map
 }, [filteredEvents])

 const monthStats = useMemo(() => {
  let deadlines = 0
  let exams = 0
  for (const e of filteredEvents) {
   if (e.type === "last_date") deadlines++
   else if (e.type === "exam") exams++
  }
  return { events: filteredEvents.length, deadlines, exams }
 }, [filteredEvents])

 const weeks = useMemo(() => getMonthMatrix(month), [month])

 const groupedDays = useMemo(
  () => Array.from(eventsByDay.entries()).sort((a, b) => a[0].localeCompare(b[0])),
  [eventsByDay]
 )

 const dialogEvents = dialogDay ? eventsByDay.get(dialogDay) || [] : []
 const today = new Date()
 const todayKey = toDayKey(today)
 const todayMonthKey = toMonthKey(today)
 const isCurrentMonth = month === todayMonthKey
 const [curY, curM] = month.split("-").map((v) => parseInt(v, 10))

 const openDay = (dayKey: string) => {
  setSelectedDay(dayKey)
  setDialogDay(dayKey)
 }

 const showDayInList = (dayKey: string) => {
  setSelectedDay(dayKey)
  requestAnimationFrame(() => {
   document.getElementById(`day-${dayKey}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
  })
 }

 const filtered = Boolean(query.trim() || type)
 const clearFilters = () => {
  setQuery("")
  setType("")
 }

 return (
  <div className="cj-home cj-soft text-foreground">
   <div className="cj-container pb-16 pt-6 sm:pt-10">
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
     <div className="min-w-0">
      <h1 className="cj-title text-foreground">Exam calendar</h1>
      <p className="mt-1 max-w-2xl text-muted-foreground">Last dates, exams, admit cards and results, month by month.</p>
     </div>
     <dl className="flex gap-8" aria-label={`${monthLabel(month)} in numbers`}>
      {[
       { label: "Dates", value: monthStats.events },
       { label: "Last dates", value: monthStats.deadlines },
       { label: "Exams", value: monthStats.exams },
      ].map((stat) => (
       <div key={stat.label} className="flex flex-col-reverse">
        <dt className="cj-small text-muted-foreground">{stat.label}</dt>
        <dd className="text-2xl font-bold tabular-nums leading-tight text-foreground">{loading ? "–" : stat.value}</dd>
       </div>
      ))}
     </dl>
    </header>

    <div className="mt-5" data-tour="cal-search">
     <ListSearchBar label="Search this month" search={query} onSearchChange={setQuery} placeholder="Exam or department" />
    </div>

    <div role="group" aria-label="Filter by event type" data-tour="cal-filters" className="cj-scroll -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
     {FILTERS.map((f) => {
      const active = type === f.value
      // Only the chosen type is loaded, so the other counts are known only under "All".
      const count = !f.value ? (type ? null : filteredEvents.length) : !type || active ? (typeCounts.get(f.value) ?? 0) : null
      return (
       <button key={f.value} type="button" data-tint={f.tint} aria-pressed={active} onClick={() => setType(f.value)} className="cj-chip !h-11 shrink-0 !px-4 !text-sm">
        {f.tint && <span className="cj-dot" aria-hidden />}
        {f.label}
        {count !== null && !loading && <span className="tabular-nums opacity-70">{count}</span>}
       </button>
      )
     })}
     {filtered && (
      <button type="button" onClick={clearFilters} className="cj-link min-h-11 shrink-0 px-2">
       Clear
      </button>
     )}
    </div>

    {/* Month */}
    <section aria-label={monthLabel(month)} className="cj-card mt-5 overflow-hidden" data-tour="cal-grid">
     <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-3 sm:px-5" data-tour="cal-month-nav">
      <h2 className="cj-h2 pl-1 text-foreground">{monthLabel(month)}</h2>
      <div className="flex items-center gap-1">
       <button
        type="button"
        className="cj-btn cj-btn-outline !h-10 !min-h-10 !px-4 disabled:opacity-50"
        disabled={isCurrentMonth && selectedDay === todayKey}
        onClick={() => {
         setMonth(todayMonthKey)
         showDayInList(todayKey)
        }}
       >
        Today
       </button>
       <input
        type="month"
        value={month}
        onChange={(e) => e.target.value && setMonth(e.target.value)}
        aria-label="Jump to month"
        className="cj-field !h-10 !w-40 !rounded-full !px-4 !text-sm max-sm:!hidden"
       />
       <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" className="cj-icon-btn">
        <ChevronLeft className="h-5 w-5" aria-hidden />
       </button>
       <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month" className="cj-icon-btn">
        <ChevronRight className="h-5 w-5" aria-hidden />
       </button>
      </div>
     </div>

     <div className="grid grid-cols-7 border-y border-[var(--cj-border)] bg-[var(--cj-surface-2)] text-center text-xs font-semibold text-muted-foreground" aria-hidden>
      {WEEKDAYS.map((d) => (
       <div key={d} className="py-2">
        {d}
       </div>
      ))}
     </div>

     {/* Gaps of one pixel over a tinted background draw the grid lines. */}
     <div className="grid grid-cols-7 gap-px bg-[var(--cj-border)]" aria-busy={loading}>
      {weeks.flatMap((week, w) =>
       week.map((day, c) => {
        if (day === null) return <div key={`${w}-${c}`} className="bg-[var(--cj-surface-2)]" />
        const dayKey = `${curY}-${String(curM).padStart(2, "0")}-${String(day).padStart(2, "0")}`
        return (
         <DayCell
          key={dayKey}
          day={day}
          dayKey={dayKey}
          events={loading ? [] : (eventsByDay.get(dayKey) ?? [])}
          loading={loading}
          isToday={dayKey === todayKey}
          isSelected={dayKey === selectedDay}
          onOpen={openDay}
         />
        )
       })
      )}
     </div>
    </section>

    {error && (
     <div className="mt-8">
      <ListMessage icon={TriangleAlert} title="We couldn't load the calendar" text={error}>
       <button type="button" onClick={() => fetchEvents(month, type)} className="cj-btn cj-btn-primary">
        Try again
       </button>
      </ListMessage>
     </div>
    )}

    {!loading && !error && groupedDays.length === 0 && (
     <div className="mt-8">
      <ListMessage icon={CalendarX2} title="No dates found" text={filtered ? "Try another month, or clear the search and filters." : "Nothing is listed for this month. Try another one."}>
       {filtered && (
        <button type="button" onClick={clearFilters} className="cj-btn cj-btn-primary">
         Clear filters
        </button>
       )}
      </ListMessage>
     </div>
    )}

    {/* Day by day */}
    <section className="mt-10" data-tour="cal-agenda" aria-label="Day by day">
     {groupedDays.length > 0 && (
      <>
       <h2 className="cj-h2 text-foreground">Day by day</h2>
       <ol className="mt-4 space-y-3 sm:space-y-4">
        {groupedDays.map(([dayKey, dayEvents]) => (
         <li
          key={dayKey}
          id={`day-${dayKey}`}
          className={cn("cj-card grid scroll-mt-32 gap-x-5 p-4 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:p-5 lg:scroll-mt-20", dayKey === selectedDay && "!border-foreground")}
         >
          <DayHeading dayKey={dayKey} date={dayEvents[0].date} />
          <EventList events={dayEvents} className="max-sm:mt-2" />
         </li>
        ))}
       </ol>
      </>
     )}
    </section>

    {/* Everything on one day */}
    <Dialog open={dialogDay !== null} onOpenChange={(open) => { if (!open) setDialogDay(null) }}>
     <DialogContent className="cj-home cj-soft max-h-[85vh] w-[calc(100%-2rem)] overflow-y-auto !rounded-[20px] border-[var(--cj-border)] bg-[var(--cj-surface)] p-5 text-foreground sm:p-6">
      <DialogHeader className="text-left">
       <DialogTitle className="cj-h2 pr-8">{dialogDay ? `${weekdayName(dialogDay)}, ${formatDate(dialogDay, "d MMMM")}` : ""}</DialogTitle>
       <DialogDescription className="text-sm text-muted-foreground">
        {dialogEvents.length === 0 ? "Nothing on this day." : `${dialogEvents.length} ${dialogEvents.length === 1 ? "date" : "dates"}`}
       </DialogDescription>
      </DialogHeader>
      {dialogEvents.length > 0 && <EventList events={dialogEvents} />}
     </DialogContent>
    </Dialog>

    {loading && (
     <span className="sr-only" role="status">
      Loading calendar
     </span>
    )}
   </div>
  </div>
 )
}

/** One day of the month. The whole cell opens the day; on wide screens the first entries are links too. */
function DayCell({ day, dayKey, events, loading, isToday, isSelected, onOpen }: { day: number; dayKey: string; events: CalendarEvent[]; loading: boolean; isToday: boolean; isSelected: boolean; onOpen: (dayKey: string) => void }) {
 const hidden = events.length - MAX_IN_CELL
 return (
  <div
   data-tour={events.length > 0 ? "cal-day" : undefined}
   className={cn("relative flex min-h-16 min-w-0 flex-col items-center bg-[var(--cj-surface)] p-1 sm:min-h-32 sm:items-stretch sm:p-2", isSelected && "!bg-[var(--cj-surface-2)]")}
  >
   <button
    type="button"
    onClick={() => onOpen(dayKey)}
    aria-pressed={isSelected}
    aria-label={`${formatDate(dayKey)}: ${events.length} ${events.length === 1 ? "date" : "dates"}`}
    className="absolute inset-0 transition-colors hover:bg-foreground/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]"
   />
   <span
    aria-hidden
    className={cn(
     "pointer-events-none flex h-7 w-7 items-center justify-center rounded-full text-sm tabular-nums",
     isToday ? "bg-foreground font-bold text-background" : events.length > 0 ? "font-semibold text-foreground" : "text-muted-foreground"
    )}
   >
    {day}
   </span>

   {loading && <span className="cj-skel mt-1.5 h-2 w-6 sm:h-5 sm:w-full" aria-hidden />}

   {events.length > 0 && (
    <>
     {/* Phones: dots and the number of dates. */}
     <span className="pointer-events-none mt-1 flex flex-col items-center gap-0.5 sm:hidden" aria-hidden>
      <span className="flex gap-0.5">
       {events.slice(0, 3).map((e, i) => (
        <span key={i} data-tint={CALENDAR_KIND[e.type].tint} className="cj-dot !h-1.5 !w-1.5" />
       ))}
      </span>
      <span className="text-[0.6875rem] font-semibold leading-tight tabular-nums text-muted-foreground">{events.length}</span>
     </span>

     <ul className="mt-1.5 hidden min-w-0 space-y-1 sm:block">
      {events.slice(0, MAX_IN_CELL).map((e, i) => (
       <li key={i}>
        <Link prefetch={false}
         href={e.href}
         data-tint={CALENDAR_KIND[e.type].tint}
         title={`${CALENDAR_TYPE_STYLES[e.type].label}: ${cleanTitle(e.title)}`}
         className="cj-tint relative block truncate rounded-[6px] px-1.5 py-1 text-xs font-medium leading-tight hover:underline"
        >
         {cleanTitle(e.title)}
        </Link>
       </li>
      ))}
      {hidden > 0 && <li className="pointer-events-none px-1.5 text-xs font-semibold text-muted-foreground">+{hidden} more</li>}
     </ul>
    </>
   )}
  </div>
 )
}

function DayHeading({ dayKey, date }: { dayKey: string; date: string }) {
 const left = daysUntil(date)
 return (
  <div className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-0">
   <p className="flex items-baseline gap-2 text-foreground sm:block">
    <span className="text-2xl font-bold tabular-nums leading-none sm:text-3xl">{dayNumber(dayKey)}</span>
    <span className="text-sm text-muted-foreground sm:mt-1 sm:block">{weekdayName(dayKey)}</span>
   </p>
   {left <= 7 && (
    <span className={cn("cj-badge sm:mt-2", left >= 0 && "cj-badge-urgent")}>{left < 0 ? "Passed" : left === 0 ? "Today" : left === 1 ? "Tomorrow" : `In ${left} days`}</span>
   )}
  </div>
 )
}

function EventList({ events, className }: { events: CalendarEvent[]; className?: string }) {
 return (
  <ul className={cn("-mx-2 min-w-0", className)}>
   {events.map((e, i) => {
    const { icon: Icon, tint } = CALENDAR_KIND[e.type]
    return (
     <li key={i}>
      <Link prefetch={false} href={e.href} className="cj-row flex min-h-12 items-center gap-3 px-2 py-2">
       <span data-tint={tint} className="cj-tint flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border" aria-hidden>
        <Icon className="h-4 w-4" />
       </span>
       <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold leading-snug text-foreground">{cleanTitle(e.title)}</span>
        <span className="cj-small mt-0.5 line-clamp-1 text-muted-foreground">
         {humanizeKey(e.label)} · {e.department}
        </span>
       </span>
       <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
     </li>
    )
   })}
  </ul>
 )
}
