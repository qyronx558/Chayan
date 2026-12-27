/** Expected dates are calculated from real past dates, never written by an AI. */

const DAY_MS = 86_400_000
export const MIN_YEARS = 3
/** Past dates further apart than this follow no pattern worth showing. */
const MAX_SPREAD_DAYS = 45
const MIN_HALF_RANGE_DAYS = 3
/** One unusual year, such as 2020, must not move the estimate. */
const OUTLIER_DAYS = 30

export interface PastRelease {
  year: number
  releasedOn: Date
}

export interface ExpectedRange {
  from: Date
  to: Date
  /** How many past years the range rests on. */
  years: number
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** Days between 1 January of the cycle year and the release; negative when it came out the year before. */
const dayInCycle = ({ year, releasedOn }: PastRelease) => (releasedOn.getTime() - Date.UTC(year, 0, 1)) / DAY_MS

/**
 * The usual window for the cycle, always including last time's day, or null when
 * last year's date is unknown or the past gives no reliable pattern: boards do move their dates. */
export function estimateRelease(releases: PastRelease[], cycleYear: number): ExpectedRange | null {
  const past = releases.filter((release) => release.year < cycleYear)
  if (past.length < MIN_YEARS) return null
  const days = past.map(dayInCycle)
  const usual = median(days)
  const isTypical = (day: number) => Math.abs(day - usual) <= OUTLIER_DAYS
  const typical = days.filter(isTypical)
  const lastYear = past.find((release) => release.year === cycleYear - 1)
  if (!lastYear) return null
  const latestDay = dayInCycle(lastYear)
  if (!isTypical(latestDay)) return null
  if (typical.length < MIN_YEARS || Math.max(...typical) - Math.min(...typical) > MAX_SPREAD_DAYS) return null
  const center = median(typical)
  const halfRange = Math.max(MIN_HALF_RANGE_DAYS, median(typical.map((day) => Math.abs(day - center))))
  const toDate = (day: number) => new Date(Date.UTC(cycleYear, 0, 1) + Math.round(day) * DAY_MS)
  return { from: toDate(Math.min(center - halfRange, latestDay)), to: toDate(Math.max(center + halfRange, latestDay)), years: typical.length }
}

const FINISHED_AFTER_DAYS = 60

/** The first cycle that has no known release and whose usual dates are not long over. */
export function upcomingCycle(releases: PastRelease[], now: Date): number {
  const latest = Math.max(0, ...releases.map((release) => release.year))
  const candidate = Math.max(latest + 1, now.getUTCFullYear())
  const expected = estimateRelease(releases, candidate)
  const isOver = expected !== null && expected.to.getTime() + FINISHED_AFTER_DAYS * DAY_MS < now.getTime()
  return isOver ? candidate + 1 : candidate
}
