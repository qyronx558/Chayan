import { formatDate } from "@/lib/utils"
import { feeKpi, parseFeeBars, shortFact, type Deadline } from "@/lib/job-insights"

/** The text fields of a government job, as stored. */
export interface JobText {
  totalVacancies: number | null
  salary: string | null
  ageLimit: string | null
  ageRelaxation: string | null
  education: string | null
  experience: string | null
  applicationFee: string | null
  lastDate: string | null
}

export interface JobFact {
  label: string
  value: string
  note?: string
  urgent?: boolean
}

/**
 * Decides where each field is shown: short values become key facts, long ones
 * go to the eligibility or fee section. Never both. Shared by the list preview
 * and the job page so the two always agree.
 */
export function jobFacts(job: JobText, deadline: Deadline) {
  const salary = shortFact(job.salary, 30)
  const age = shortFact(job.ageLimit, 26)
  const education = shortFact(job.education, 36)
  const feeBars = parseFeeBars(job.applicationFee)
  const flatFee = shortFact(job.applicationFee, 30)
  const fee = feeBars.length >= 2 ? feeKpi(job.applicationFee) : flatFee

  const facts: JobFact[] = []
  if (job.totalVacancies) facts.push({ label: "Vacancies", value: job.totalVacancies.toLocaleString("en-IN") })
  if (job.lastDate) facts.push({ label: "Last date", value: formatDate(job.lastDate), note: deadline.label, urgent: deadline.state === "urgent" })
  if (salary) facts.push({ label: "Salary", value: salary })
  if (education) facts.push({ label: "Qualification", value: education })
  if (age) facts.push({ label: "Age limit", value: age })
  if (fee) facts.push({ label: "Fee", value: fee })

  const eligibility: { label: string; html: string }[] = []
  if (!education && job.education) eligibility.push({ label: "Qualification", html: job.education })
  if (!age && job.ageLimit) eligibility.push({ label: "Age limit", html: job.ageLimit })
  if (job.ageRelaxation) eligibility.push({ label: "Age relaxation", html: job.ageRelaxation })
  if (job.experience) eligibility.push({ label: "Experience", html: job.experience })
  if (!salary && job.salary) eligibility.push({ label: "Salary", html: job.salary })

  return { facts, eligibility, feeBars, feeNeedsSection: Boolean(job.applicationFee) && !flatFee }
}
