import { beforeEach, describe, expect, it, vi } from "vitest"

const KEY = "ChayanJobs_toolDetails"
const saved = new Map<string, string>()
const load = async () => {
  vi.resetModules()
  return import("@/lib/tools/device-details")
}

beforeEach(() => {
  saved.clear()
  vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) })
})

describe("tool details on the device", () => {
  it("writes nothing until the visitor agrees, and deletes on request", async () => {
    const { updateDetails, rememberDetails, clearDetails } = await load()
    updateDetails({ birth: "2000-05-10" })
    expect(saved.has(KEY)).toBe(false)
    rememberDetails(true)
    expect(JSON.parse(saved.get(KEY)!)).toMatchObject({ birth: "2000-05-10" })
    rememberDetails(false)
    expect(saved.has(KEY)).toBe(false)
    rememberDetails(true)
    clearDetails()
    expect(saved.has(KEY)).toBe(false)
  })

  it("survives damaged storage", async () => {
    saved.set(KEY, "{broken")
    const { updateDetails, rememberDetails } = await load()
    rememberDetails(true)
    updateDetails({ study: "iti" })
    expect(JSON.parse(saved.get(KEY)!)).toMatchObject({ birth: "", study: "iti" })
  })
})

it("takes only what is certain from a profile", async () => {
  const { detailsFromProfile } = await load()
  expect(detailsFromProfile({ dateOfBirth: "2000-05-10T00:00:00.000Z", qualification: "Post Graduate" })).toEqual({ birth: "2000-05-10", study: "postgraduate" })
  expect(detailsFromProfile({ dateOfBirth: null, qualification: "Engineering" })).toEqual({})
})
