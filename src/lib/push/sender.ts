import { sendNotification } from "web-push"
import type { PushMessage } from "@/lib/push/messages"

export interface PushAddress {
  endpoint: string
  p256dh: string
  auth: string
}

/** "gone": the visitor removed the permission or the browser, so the address will never work again. */
export type SendOutcome = "sent" | "gone" | "failed"
export type SendPush = (address: PushAddress, message: PushMessage) => Promise<SendOutcome>

const TIMEOUT_MS = 10_000
/** How long the browser maker keeps a message for a phone that is switched off. */
const KEEP_FOR_S = 2 * 86_400
const GONE_STATUSES = [404, 410]

/** Null when the keys are not set up (docs/push-alerts.md). */
export function createPushSender(env: Record<string, string | undefined> = process.env): SendPush | null {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env
  if (!publicKey || !privateKey || !subject) return null
  const options = { vapidDetails: { publicKey, privateKey, subject }, TTL: KEEP_FOR_S, timeout: TIMEOUT_MS }
  return async ({ endpoint, p256dh, auth }, message) => {
    try {
      await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), options)
      return "sent"
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode
      if (status && GONE_STATUSES.includes(status)) return "gone"
      console.error(`push to ${new URL(endpoint).hostname} failed: ${status ?? (error instanceof Error ? error.message : error)}`)
      return "failed"
    }
  }
}
