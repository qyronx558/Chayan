import { describe, expect, it } from "vitest"
import { isPushServiceEndpoint } from "@/lib/push/endpoint"

describe("isPushServiceEndpoint", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-pn1p.notify.windows.com/w/?token=abc",
  ])("accepts %s", (endpoint) => expect(isPushServiceEndpoint(endpoint)).toBe(true))

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com.evil.test/abc",
    "https://evilpush.apple.com/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://user@fcm.googleapis.com/abc",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/abc",
    "not a url",
  ])("refuses %s", (endpoint) => expect(isPushServiceEndpoint(endpoint)).toBe(false))
})
