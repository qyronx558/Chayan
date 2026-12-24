const DAY_MS = 86_400_000

/** Candidates can still apply: not expired, and the last date (a whole day) has not passed. */
export function isJobOpen(job: { status: string; lastDate: Date | null }, now: Date = new Date()): boolean {
  if (job.status === "EXPIRED") return false
  return !job.lastDate || job.lastDate.getTime() + DAY_MS > now.getTime()
}
