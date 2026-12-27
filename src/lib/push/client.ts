"use client"

import { useCallback } from "react"
import { useDeviceValue } from "@/hooks/useDeviceValue"
import { MAX_FOLLOWS } from "@/lib/push/limits"

export interface FollowTarget {
  kind: "job" | "exam"
  id: string
}

export interface Follow extends FollowTarget {
  title: string
  path: string
}

/** Whether this browser can receive alerts; "needs-home-screen" is Safari on iPhone before the site is installed. */
export type PushSupport = "ready" | "blocked" | "needs-home-screen" | "unsupported"

const STORAGE_KEY = "cj-follows"
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""

export const FOLLOW_NOT_SAVED = "Your alerts were not changed. Check your connection and try again."
export const isPushConfigured = PUBLIC_KEY !== ""

export function pushSupport(): PushSupport {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return Notification.permission === "denied" ? "blocked" : "ready"
  return isIosSafari() ? "needs-home-screen" : "unsupported"
}

function isIosSafari(): boolean {
  const isIpadAsMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1
  const isAppleDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) || isIpadAsMac
  return isAppleDevice && /Safari/.test(navigator.userAgent)
}

const hasPermission = () => "Notification" in window && Notification.permission === "granted"
const isSame = (a: FollowTarget, b: FollowTarget) => a.kind === b.kind && a.id === b.id

function parseFollows(stored: string): Follow[] {
  try {
    const follows: unknown = JSON.parse(stored)
    return Array.isArray(follows) ? (follows as Follow[]) : []
  } catch {
    return []
  }
}

async function subscribe(): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
  await navigator.serviceWorker.ready
  return (await registration.pushManager.getSubscription()) ?? registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUBLIC_KEY })
}

/** Sends the whole list, so a device whose address changed is complete again after its next save. */
async function saveOnServer(follows: Follow[]): Promise<Follow[]> {
  const subscription = await subscribe()
  const idsOf = (kind: Follow["kind"]) => follows.filter((follow) => follow.kind === kind).map((follow) => follow.id)
  const response = await fetch("/api/push/follow", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: subscription.toJSON(), jobIds: idsOf("job"), examEventIds: idsOf("exam") }),
  })
  if (!response.ok) throw new Error(`Could not save follows: HTTP ${response.status}`)
  const { data } = (await response.json()) as { data: { jobIds: string[]; examEventIds: string[] } }
  const saved = new Set([...data.jobIds, ...data.examEventIds])
  return follows.filter((follow) => saved.has(follow.id))
}

export async function askPermission(): Promise<boolean> {
  return (await Notification.requestPermission()) === "granted"
}

export async function showConfirmation(title: string): Promise<void> {
  const registration = await navigator.serviceWorker.ready
  await registration.showNotification("Alerts are on", { body: `We will tell you here about: ${title}`, tag: "confirmation", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", data: { path: "/following" } })
}

/** What this device follows. Reading it never calls the server. */
export function useFollows() {
  const [stored, setStored] = useDeviceValue(STORAGE_KEY)
  const follows = stored && hasPermission() ? parseFollows(stored) : []

  const save = useCallback(
    async (change: (current: Follow[]) => Follow[]): Promise<Follow[]> => {
      const saved = await saveOnServer(change(hasPermission() ? parseFollows(localStorage.getItem(STORAGE_KEY) ?? "") : []))
      setStored(saved.length ? JSON.stringify(saved) : "")
      return saved
    },
    [setStored],
  )

  return {
    follows,
    isFull: follows.length >= MAX_FOLLOWS,
    isFollowing: (target: FollowTarget) => follows.some((follow) => isSame(follow, target)),
    follow: useCallback((target: Follow) => save((current) => [...current.filter((follow) => !isSame(follow, target)), target]), [save]),
    stop: useCallback((target: FollowTarget) => save((current) => current.filter((follow) => !isSame(follow, target))), [save]),
    stopAll: useCallback(() => save(() => []), [save]),
    refresh: useCallback(() => save((current) => current), [save]),
  }
}
