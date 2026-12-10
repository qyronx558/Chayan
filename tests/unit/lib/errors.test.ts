import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { UserFacingError, errorStatus, publicErrorMessage, toErrorResponse } from "@/lib/errors"
import { FeedError } from "@/lib/private-jobs/feeds"
import { forbidden } from "@/lib/admin/access"

const prismaError = (code: string, message = `Invalid \`prisma.job.create()\` invocation: secret detail (${code})`) =>
  Object.assign(new Error(message), { code, name: "PrismaClientKnownRequestError" })

describe("error responses", () => {
  let consoleError: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
  })
  afterEach(() => consoleError.mockRestore())

  it("passes user-facing messages and statuses through", async () => {
    const res = toErrorResponse(new UserFacingError("Purge blocked: legal hold is on", 409), "Purge failed")
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ success: false, error: "Purge blocked: legal hold is on" })
    expect(consoleError).not.toHaveBeenCalled()
  })

  it("hides unexpected errors behind the fallback and logs them", async () => {
    const res = toErrorResponse(new Error("connect ECONNREFUSED 10.0.0.5:5432"), "Failed to fetch jobs")
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ success: false, error: "Failed to fetch jobs" })
    expect(consoleError).toHaveBeenCalledOnce()
  })

  it("maps known Prisma codes without leaking the query", async () => {
    const notFound = toErrorResponse(prismaError("P2025"), "Failed")
    expect(notFound.status).toBe(404)
    expect(await notFound.json()).toEqual({ success: false, error: "Not found" })

    const dup = toErrorResponse(prismaError("P2002"), "Failed")
    expect(dup.status).toBe(409)
    expect(JSON.stringify(await dup.json())).not.toContain("prisma")

    const migrate = toErrorResponse(prismaError("P2021"), "Failed")
    expect(migrate.status).toBe(503)
    expect(await migrate.json()).toMatchObject({ migrate: true })
  })

  it("treats a database outage as 503, not as a client error", () => {
    const init = Object.assign(new Error("Can't reach database server at db.internal:5432"), {
      name: "PrismaClientInitializationError",
      errorCode: "P1001",
    })
    expect(errorStatus(init)).toBe(503)
    expect(publicErrorMessage(init, "Failed")).not.toContain("db.internal")
  })

  it("keeps the explicit status for unexpected errors", () => {
    expect(toErrorResponse("boom", "Failed", { status: 502 }).status).toBe(502)
    expect(errorStatus(new Error("x"), 502)).toBe(502)
  })

  it("covers the app's own error types", () => {
    expect(publicErrorMessage(new FeedError("Board not found - check the board token", 404), "x")).toBe(
      "Board not found - check the board token"
    )
    expect(errorStatus(new FeedError("Unexpected Lever response"))).toBe(502)
    expect(errorStatus(forbidden())).toBe(403)
  })
})
