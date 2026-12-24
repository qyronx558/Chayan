import type { Prisma, PrivateJobSource } from "@prisma/client"

/** Every live, reviewed private job is offered to search engines, whoever wrote it. */
export const INDEXABLE_PRIVATE_JOB_WHERE = {
  status: "ACTIVE",
  moderation: "APPROVED",
} satisfies Prisma.PrivateJobWhereInput

export function isIndexablePrivateJob(job: { status: string; moderation: string }): boolean {
  return job.status === "ACTIVE" && job.moderation === "APPROVED"
}

/** Feed postings repeat the employer's own text word for word, so their pages carry no ads. */
export function isCopiedPrivateJob(job: { source: PrivateJobSource }): boolean {
  return job.source === "ATS_FEED"
}
