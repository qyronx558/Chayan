"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Bell } from "lucide-react"
import { ConfirmDialog } from "@/components/account/ConfirmDialog"
import { ListMessage } from "@/components/listing/ListMessage"
import { toast } from "@/components/ui/toast"
import { FOLLOW_NOT_SAVED, useFollows, type Follow } from "@/lib/push/client"

export function FollowingList() {
  const { follows, follow, stop, stopAll, refresh } = useFollows()
  const [isConfirming, setIsConfirming] = useState(false)
  const wasRefreshed = useRef(false)
  const count = follows.length

  useEffect(() => {
    if (!count || wasRefreshed.current) return
    wasRefreshed.current = true
    refresh().catch((error: unknown) => console.error("[push] follows not refreshed:", error))
  }, [count, refresh])

  const attempt = async (change: () => Promise<unknown>): Promise<boolean> => {
    try {
      await change()
      return true
    } catch (error) {
      console.error("[push] change not saved:", error)
      toast(FOLLOW_NOT_SAVED, "destructive")
      return false
    }
  }

  const stopOne = async (item: Follow) => {
    if (await attempt(() => stop(item))) toast("Alerts stopped", "default", { label: "Undo", onClick: () => void attempt(() => follow(item)) })
  }

  if (!count) {
    return (
      <ListMessage icon={Bell} title="You follow nothing yet" text="Tap Follow on a job, admit card or exam page. We will tell you on this device when there is news.">
        <Link href="/jobs" className="cj-btn cj-btn-primary">See open jobs</Link>
      </ListMessage>
    )
  }

  return (
    <>
      <ul className="cj-card divide-y divide-[var(--cj-border)]">
        {follows.map((item) => (
          <li key={`${item.kind}-${item.id}`} className="flex items-center gap-4 px-5 py-3">
            <Link href={item.path} className="flex min-h-11 min-w-0 flex-1 items-center font-semibold text-foreground hover:underline">
              <span className="line-clamp-2 break-words">{item.title}</span>
            </Link>
            <button type="button" onClick={() => stopOne(item)} aria-label={`Stop alerts for ${item.title}`} className="cj-btn cj-btn-outline shrink-0">Stop</button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setIsConfirming(true)} className="cj-btn cj-btn-outline mt-5">Stop all alerts</button>
      <ConfirmDialog
        open={isConfirming}
        onOpenChange={setIsConfirming}
        title="Stop all alerts?"
        text={`You will get no more alerts for ${count === 1 ? "the page" : `the ${count} pages`} you follow on this device.`}
        confirmLabel="Stop all alerts"
        onConfirm={() => attempt(stopAll)}
      />
    </>
  )
}
