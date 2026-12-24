import { describe, expect, it } from "vitest"
import { INDEXABLE_PRIVATE_JOB_WHERE, isCopiedPrivateJob, isIndexablePrivateJob } from "@/lib/private-jobs/indexing"

describe("isIndexablePrivateJob", () => {
  it("offers every live, reviewed posting to search engines", () => {
    expect(isIndexablePrivateJob({ status: "ACTIVE", moderation: "APPROVED" })).toBe(true)
  })

  it("keeps closed or unreviewed postings out of search", () => {
    expect(isIndexablePrivateJob({ status: "CLOSED", moderation: "APPROVED" })).toBe(false)
    expect(isIndexablePrivateJob({ status: "ACTIVE", moderation: "PENDING" })).toBe(false)
  })

  it("uses the same rule for database queries", () => {
    expect(INDEXABLE_PRIVATE_JOB_WHERE).toEqual({ status: "ACTIVE", moderation: "APPROVED" })
  })
})

describe("isCopiedPrivateJob", () => {
  it("marks only postings that came from an employer feed", () => {
    expect(isCopiedPrivateJob({ source: "ATS_FEED" })).toBe(true)
    expect(isCopiedPrivateJob({ source: "MANUAL" })).toBe(false)
  })
})
