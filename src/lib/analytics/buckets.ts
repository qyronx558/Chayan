import { format } from "date-fns"
import { daysBefore, startOfUtcDay, toUtcDayKey } from "@/lib/dates"
import { bucketCountForRange, bucketSizeForRange } from "./parse"
import { deltaPct, type MetricSeries, type TrendBucket } from "./types"
import type { DayCounts, Period } from "./queries"

const DAY_MS = 86_400_000
const SPARK_POINTS = 12

export interface Timeline {
  days: number
  current: Period
  previous: Period
  size: number
  count: number
  labels: string[]
}

export function timelineFor(days: number, now: Date): Timeline {
  const until = new Date(startOfUtcDay(now).getTime() + DAY_MS)
  const since = daysBefore(until, days)
  const size = bucketSizeForRange(days)
  const count = bucketCountForRange(days)
  const labels = Array.from({ length: count }, (_, i) => {
    const lastDay = daysBefore(until, (count - 1 - i) * size + 1)
    return days > 7 ? format(lastDay, "d MMM") : format(lastDay, "EEE")
  })
  return { days, current: { since, until }, previous: { since: daysBefore(since, days), until: since }, size, count, labels }
}

export function bucketize(counts: DayCounts, period: Period, timeline: Timeline): number[] {
  const buckets = new Array<number>(timeline.count).fill(0)
  for (const [day, value] of counts) {
    const dayStart = new Date(`${day}T00:00:00Z`).getTime()
    if (dayStart < period.since.getTime() || dayStart >= period.until.getTime()) continue
    const daysFromEnd = Math.floor((period.until.getTime() - dayStart - 1) / DAY_MS)
    const index = timeline.count - 1 - Math.floor(daysFromEnd / timeline.size)
    if (index >= 0) buckets[index] += value
  }
  return buckets
}

export function dayCountsOf<T extends { date: Date }>(rows: T[], value: (row: T) => number): DayCounts {
  return new Map(rows.map((row) => [toUtcDayKey(row.date), value(row)]))
}

export interface SeriesInput {
  key: string
  label: string
  current: number[]
  previous: number[]
}

export function series(timeline: Timeline, { key, label, current, previous }: SeriesInput): MetricSeries {
  const buckets: TrendBucket[] = timeline.labels.map((bucketLabel, i) => ({
    label: bucketLabel,
    current: current[i] ?? 0,
    previous: previous[i] ?? 0,
  }))
  const total = sum(current)
  return { key, label, buckets, total, deltaPct: deltaPct(total, sum(previous)) }
}

export function spark(buckets: number[]): number[] {
  if (buckets.length <= SPARK_POINTS) return buckets
  const step = Math.ceil(buckets.length / SPARK_POINTS)
  const out: number[] = []
  for (let i = 0; i < buckets.length; i += step) out.push(sum(buckets.slice(i, i + step)))
  return out
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function totalOf(counts: DayCounts): number {
  return sum([...counts.values()])
}
