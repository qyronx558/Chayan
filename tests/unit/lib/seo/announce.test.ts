import { beforeEach, describe, expect, it, vi } from "vitest"

const { after, flushIndexNow, notifyGoogleOfJobs, isProduction } = vi.hoisted(() => ({
  after: vi.fn(),
  flushIndexNow: vi.fn(),
  notifyGoogleOfJobs: vi.fn(),
  isProduction: vi.fn(),
}))
vi.mock("next/server", () => ({ after }))
vi.mock("@/lib/app-env", () => ({ isProduction }))
vi.mock("@/lib/seo/indexnow", () => ({ flushIndexNow }))
vi.mock("@/lib/seo/google-indexing", () => ({ notifyGoogleOfJobs }))

import { scheduleSearchEngineNotice } from "@/lib/seo/announce"

beforeEach(() => {
  vi.clearAllMocks()
  isProduction.mockReturnValue(true)
})

describe("scheduleSearchEngineNotice", () => {
  it("never pings from local or dev copies", () => {
    isProduction.mockReturnValue(false)
    scheduleSearchEngineNotice()
    expect(after).not.toHaveBeenCalled()
  })

  it("does not fail outside a request", () => {
    after.mockImplementationOnce(() => {
      throw new Error("no request scope")
    })
    expect(scheduleSearchEngineNotice).not.toThrow()
  })

  it("runs once for a bulk upload, and a failed ping does not stop the other", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    flushIndexNow.mockRejectedValue(new Error("down"))
    scheduleSearchEngineNotice()
    scheduleSearchEngineNotice()
    expect(after).toHaveBeenCalledTimes(1)
    await after.mock.calls[0][0]()
    expect(notifyGoogleOfJobs).toHaveBeenCalledTimes(1)
    scheduleSearchEngineNotice()
    expect(after).toHaveBeenCalledTimes(2)
  })
})
