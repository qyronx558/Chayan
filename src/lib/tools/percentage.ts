export interface MarksRow {
  got: number
  outOf: number
}

/** Limits that notices commonly ask for. */
export const PERCENT_LIMITS = [50, 55, 60] as const

/** All marks over all maximum marks. Averaging each semester's percentage would give a wrong answer. */
export function percentageOf(rows: MarksRow[]): number | null {
  const outOf = rows.reduce((sum, row) => sum + row.outOf, 0)
  if (outOf <= 0) return null
  return clean((rows.reduce((sum, row) => sum + row.got, 0) / outOf) * 100)
}

export type CgpaRule = { multiplyBy: number; subtract?: number }

export function percentageFromCgpa(cgpa: number, { multiplyBy, subtract = 0 }: CgpaRule): number | null {
  const percent = clean((cgpa - subtract) * multiplyBy)
  return percent >= 0 && percent <= 100 ? percent : null
}

/** Removes the tiny errors of computer decimals, so 60 is 60 and not 59.99999999999999. */
const clean = (value: number) => Number(value.toFixed(8))

/** Never rounded up: 59.996 percent is less than 60. */
export const reaches = (percent: number, limit: number): boolean => percent >= limit

/** The two decimals a form asks for. */
export const formatPercent = (percent: number): string => (Math.round((percent + Number.EPSILON) * 100) / 100).toFixed(2)
