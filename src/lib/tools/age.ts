/** Calendar dates as YYYY-MM-DD text: no clock and no time zone can move a birthday. */
export type IsoDay = string

interface DayParts {
  year: number
  month: number
  day: number
}

export interface Age {
  years: number
  months: number
  days: number
}

/** Birth dates allowed, both inclusive. Null means no limit on that side. */
export interface BirthWindow {
  from: IsoDay | null
  to: IsoDay | null
}

const DAY_MS = 86_400_000
const MONTHS_PER_YEAR = 12

const pad = (value: number, width = 2) => String(value).padStart(width, "0")
const toIso = ({ year, month, day }: DayParts): IsoDay => `${pad(year, 4)}-${pad(month)}-${pad(day)}`
const toMs = (iso: IsoDay) => Date.parse(`${iso}T00:00:00Z`)
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

function parts(iso: IsoDay): DayParts {
  const [year, month, day] = iso.split("-").map(Number)
  return { year, month, day }
}

export function isIsoDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const { year, month, day } = parts(value)
  return year >= 1900 && year <= 2100 && month >= 1 && month <= MONTHS_PER_YEAR && day >= 1 && day <= daysInMonth(year, month)
}

export function addDays(iso: IsoDay, days: number): IsoDay {
  return new Date(toMs(iso) + days * DAY_MS).toISOString().slice(0, 10)
}

export const daysBetween = (from: IsoDay, to: IsoDay): number => Math.round((toMs(to) - toMs(from)) / DAY_MS)

/** Moves by whole months; a day that does not exist becomes the last day of that month. */
export function addMonths(iso: IsoDay, months: number): IsoDay {
  const { year, month, day } = parts(iso)
  const index = year * MONTHS_PER_YEAR + (month - 1) + months
  const target = { year: Math.floor(index / MONTHS_PER_YEAR), month: (index % MONTHS_PER_YEAR) + 1 }
  return toIso({ ...target, day: Math.min(day, daysInMonth(target.year, target.month)) })
}

export const addYears = (iso: IsoDay, years: number): IsoDay => addMonths(iso, Math.round(years * MONTHS_PER_YEAR))

/** Exact age on a day, or null when the birth date is later or not a real date. */
export function ageOn(birth: IsoDay, on: IsoDay): Age | null {
  if (!isIsoDay(birth) || !isIsoDay(on) || birth > on) return null
  const from = parts(birth)
  const to = parts(on)
  let months = (to.year - from.year) * MONTHS_PER_YEAR + to.month - from.month
  if (to.day < from.day) months -= 1
  const lastMonthly = addMonths(birth, months)
  return { years: Math.floor(months / MONTHS_PER_YEAR), months: months % MONTHS_PER_YEAR, days: Math.round((toMs(on) - toMs(lastMonthly)) / DAY_MS) }
}

/**
 * Birth dates for "at least `min`, and not yet `max`" on a day. This is how SSC,
 * UPSC and IBPS print it: 18-27 as on 01-08-2026 is 02-08-1999 to 01-08-2008.
 */
export function birthWindow(min: number | null, max: number | null, on: IsoDay): BirthWindow {
  return {
    from: max === null ? null : addDays(addYears(on, -max), 1),
    to: min === null ? null : addYears(on, -min),
  }
}

export function isInWindow(birth: IsoDay, window: BirthWindow): boolean {
  return (window.from === null || birth >= window.from) && (window.to === null || birth <= window.to)
}

/** Last day on which a person has not yet reached `max` years. */
export function lastDayBelow(birth: IsoDay, max: number): IsoDay {
  return addDays(addYears(birth, max), -1)
}

export function formatDay(iso: IsoDay): string {
  return new Date(toMs(iso)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
}

/** Today in India, where the last dates apply. */
export function todayInIndia(now: Date = new Date()): IsoDay {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}
