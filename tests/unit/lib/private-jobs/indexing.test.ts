import { describe, expect, it } from "vitest"
import { INDEXABLE_PRIVATE_JOB_WHERE, isIndexablePrivateJob } from "@/lib/private-jobs/indexing"

const live = { status: "ACTIVE", moderation: "APPROVED" } as const

describe("isIndexablePrivateJob", () => {
  it("indexes live postings written for the site", () => {
    expect(isIndexablePrivateJob({ ...live, source: "MANUAL" })).toBe(true)
    expect(isIndexablePrivateJob({ ...live, source: "EMPLOYER" })).toBe(true)
  })

  it("keeps postings copied from employer feeds out of search", () => {
    expect(isIndexablePrivateJob({ ...live, source: "ATS_FEED" })).toBe(false)
  })

  it("keeps closed or unreviewed postings out of search", () => {
    expect(isIndexablePrivateJob({ ...live, status: "CLOSED", source: "MANUAL" })).toBe(false)
    expect(isIndexablePrivateJob({ ...live, moderation: "PENDING", source: "EMPLOYER" })).toBe(false)
  })

  it("uses the same rule for database queries", () => {
    expect(INDEXABLE_PRIVATE_JOB_WHERE).toEqual({ status: "ACTIVE", moderation: "APPROVED", source: { not: "ATS_FEED" } })
  })
})
