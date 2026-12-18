import type { Prisma, PrivateJobSource } from "@prisma/client"

/**
 * Feed postings repeat the employer's own job text word for word, as published on its careers
 * page and many job boards. They stay open to visitors, but only postings written for this site
 * (by staff or employers) are offered to search engines and carry ads.
 */
const COPIED_SOURCE: PrivateJobSource = "ATS_FEED"

export const INDEXABLE_PRIVATE_JOB_WHERE = {
  status: "ACTIVE",
  moderation: "APPROVED",
  source: { not: COPIED_SOURCE },
} satisfies Prisma.PrivateJobWhereInput

export function isIndexablePrivateJob(job: { status: string; moderation: string; source: PrivateJobSource }): boolean {
  return job.status === "ACTIVE" && job.moderation === "APPROVED" && job.source !== COPIED_SOURCE
}
