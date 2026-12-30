import { stripHtmlToText } from "@/lib/blog-prose"
import { prisma } from "@/lib/prisma"
import { readCriteria } from "@/lib/tools/job-criteria"
import type { OpenJob } from "@/lib/tools/match-jobs"

const EXCERPT_LENGTH = 180

const JOB_FIELDS = {
  slug: true,
  title: true,
  summary: true,
  jobLevel: true,
  ageLimit: true,
  education: true,
  experience: true,
  lastDate: true,
  department: { select: { name: true } },
  state: { select: { name: true, slug: true } },
} as const

function excerpt(html: string | null): string | null {
  const text = html ? stripHtmlToText(html).replace(/\s+/g, " ").trim() : ""
  if (!text) return null
  return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH).trimEnd()}…` : text
}

/** Approved jobs that still take applications, with their rules read once for every visitor. */
export async function listOpenJobs(startOfToday: Date): Promise<OpenJob[]> {
  const rows = await prisma.job.findMany({
    where: { moderation: "APPROVED", status: "ACTIVE", OR: [{ lastDate: null }, { lastDate: { gte: startOfToday } }] },
    select: JOB_FIELDS,
    orderBy: { lastDate: "asc" },
  })
  return rows.map((row) => {
    const lastDate = row.lastDate?.toISOString().slice(0, 10) ?? null
    return {
      slug: row.slug,
      title: row.title,
      department: row.department.name,
      level: row.jobLevel,
      state: row.state,
      lastDate,
      criteria: readCriteria(row, lastDate),
      ageText: excerpt(row.ageLimit),
      studyText: excerpt(row.education),
    }
  })
}
