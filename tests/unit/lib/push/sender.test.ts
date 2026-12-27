import { afterEach, describe, expect, it, vi } from "vitest"

const sendNotification = vi.hoisted(() => vi.fn())
vi.mock("web-push", () => ({ sendNotification }))

import { createPushSender } from "@/lib/push/sender"

const keys = { NEXT_PUBLIC_VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private", VAPID_SUBJECT: "https://example.com" }
const address = { endpoint: "https://fcm.googleapis.com/fcm/send/secret-token", p256dh: "p", auth: "a" }
const message = { title: "Result is out", body: "SSC CGL", path: "/result/x", tag: "result:1" }

afterEach(() => sendNotification.mockReset())

describe("createPushSender", () => {
  it("is off until all three keys are set", () => {
    expect(createPushSender({})).toBeNull()
    expect(createPushSender({ ...keys, VAPID_PRIVATE_KEY: "" })).toBeNull()
  })

  it("sends the message to the device", async () => {
    sendNotification.mockResolvedValue({ statusCode: 201 })
    expect(await createPushSender(keys)!(address, message)).toBe("sent")
    expect(sendNotification).toHaveBeenCalledWith({ endpoint: address.endpoint, keys: { p256dh: "p", auth: "a" } }, JSON.stringify(message), expect.objectContaining({ timeout: 10_000 }))
  })

  it.each([[404, "gone"], [410, "gone"], [429, "failed"], [500, "failed"]])("HTTP %i means %s", async (statusCode, outcome) => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    sendNotification.mockRejectedValue(Object.assign(new Error("refused"), { statusCode }))
    expect(await createPushSender(keys)!(address, message)).toBe(outcome)
  })

  it("keeps the secret address out of the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    sendNotification.mockRejectedValue(new Error("Socket timeout"))
    expect(await createPushSender(keys)!(address, message)).toBe("failed")
    expect(log.mock.calls.flat().join(" ")).not.toContain("secret-token")
  })
})
