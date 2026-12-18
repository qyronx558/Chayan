const MILLISECOND_BOUNDS = [
  0, 100, 200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 1800, 2000, 2500, 3000, 3500, 4000, 5000, 6000, 8000, 10000,
  15000, 20000, 30000,
]
const LAYOUT_SHIFT_BOUNDS = [0, 0.01, 0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1]

export const VITAL_METRICS = ["LCP", "INP", "CLS", "FCP", "TTFB"] as const
export type VitalMetric = (typeof VITAL_METRICS)[number]

export function isVitalMetric(metric: string): metric is VitalMetric {
  return (VITAL_METRICS as readonly string[]).includes(metric)
}

export function boundsFor(metric: VitalMetric): number[] {
  return metric === "CLS" ? LAYOUT_SHIFT_BOUNDS : MILLISECOND_BOUNDS
}

/** Same result as Postgres `width_bucket(value, bounds)`: how many bounds are <= value. */
export function bucketFor(metric: VitalMetric, value: number): number {
  return boundsFor(metric).filter((bound) => bound <= value).length
}

/** Upper edge of the bucket holding the given percentile, so the estimate never flatters the site. */
export function percentileFromHistogram(
  metric: VitalMetric,
  histogram: Array<{ bucket: number; samples: number }>,
  percentile: number
): number | null {
  const total = histogram.reduce((sum, row) => sum + row.samples, 0)
  if (total === 0) return null
  const bounds = boundsFor(metric)
  const target = total * percentile
  let seen = 0
  for (const row of [...histogram].sort((a, b) => a.bucket - b.bucket)) {
    seen += row.samples
    if (seen >= target) return bounds[row.bucket] ?? bounds[bounds.length - 1]
  }
  return bounds[bounds.length - 1]
}

export function templateOf(path: string): string {
  const firstSegment = path.split("/")[1]
  return firstSegment ? `/${firstSegment}` : "/"
}
