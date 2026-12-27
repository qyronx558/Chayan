import type { FollowUpStage } from "@prisma/client"

const DAY_MS = 86_400_000

export interface JobDates {
  startDate: Date | null
  lastDate: Date | null
  examDate: Date | null
  hasApplyLink: boolean
  appliesOnline: boolean
}

export interface PlannedFollowUp {
  stage: FollowUpStage
  dueFrom: Date
  dueUntil: Date
}

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS)

/** When each next step of a recruitment is worth looking for. */
export function planFollowUps({ startDate, lastDate, examDate, hasApplyLink, appliesOnline }: JobDates, now: Date): PlannedFollowUp[] {
  const plans: PlannedFollowUp[] = []
  if (appliesOnline && !hasApplyLink) plans.push({ stage: "APPLY_LINK", dueFrom: addDays(startDate ?? now, -1), dueUntil: lastDate ?? addDays(startDate ?? now, 30) })
  if (examDate) {
    plans.push({ stage: "ADMIT_CARD", dueFrom: addDays(examDate, -21), dueUntil: examDate })
    plans.push({ stage: "ANSWER_KEY", dueFrom: addDays(examDate, 1), dueUntil: addDays(examDate, 30) })
    plans.push({ stage: "RESULT", dueFrom: addDays(examDate, 14), dueUntil: addDays(examDate, 150) })
  } else if (lastDate) {
    plans.push({ stage: "RESULT", dueFrom: addDays(lastDate, 14), dueUntil: addDays(lastDate, 180) })
  }
  return plans.filter((plan) => plan.dueUntil > now)
}
