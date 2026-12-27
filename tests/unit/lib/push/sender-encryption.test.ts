import { createECDH, randomBytes } from "node:crypto"
import https from "node:https"
import { afterEach, describe, expect, it, vi } from "vitest"
import { generateVAPIDKeys } from "web-push"
import { createPushSender } from "@/lib/push/sender"

afterEach(() => vi.restoreAllMocks())

describe("createPushSender with the real web-push package", () => {
  it("encrypts the message and signs the request", async () => {
    const { publicKey, privateKey } = generateVAPIDKeys()
    const phone = createECDH("prime256v1")
    phone.generateKeys()
    const requests: { options: https.RequestOptions; body: Buffer }[] = []
    vi.spyOn(https, "request").mockImplementation(((options: https.RequestOptions, onResponse: (response: unknown) => void) => ({
      on: vi.fn(),
      write: (body: Buffer) => requests.push({ options, body }),
      end: () => onResponse({ statusCode: 201, headers: {}, on: (event: string, handle: () => void) => event === "end" && handle() }),
    })) as never)

    const send = createPushSender({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: "https://example.com" })!
    const address = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: phone.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") }
    const outcome = await send(address, { title: "Result is out", body: "SSC CGL", path: "/result/x", tag: "result:1" })

    expect(outcome).toBe("sent")
    expect(requests).toHaveLength(1)
    expect(requests[0].options).toMatchObject({ method: "POST", hostname: "fcm.googleapis.com", headers: expect.objectContaining({ Authorization: expect.stringMatching(/^vapid t=/) }) })
    expect(requests[0].body.toString()).not.toContain("Result is out")
  })
})
