"use client"

import { useState } from "react"
import { Bell, BellRing, Loader2 } from "lucide-react"
import { FollowSheet } from "@/components/push/FollowSheet"
import { toast } from "@/components/ui/toast"
import { isFeatureEnabled } from "@/lib/features"
import { FOLLOW_NOT_SAVED, isPushConfigured, pushSupport, showConfirmation, useFollows, type Follow } from "@/lib/push/client"
import { MAX_FOLLOWS } from "@/lib/push/limits"
import { cn } from "@/lib/utils"

/** Alerts on this phone for one job or exam. No account needed. */
export function FollowButton({ className, ...target }: Follow & { className?: string }) {
  const { isFollowing, isFull, follow, stop } = useFollows()
  const [isSaving, setIsSaving] = useState(false)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  if (!isPushConfigured || !isFeatureEnabled("pushAlerts")) return null

  const saveChange = async (change: () => Promise<unknown>) => {
    setIsSaving(true)
    try {
      await change()
    } catch (error) {
      console.error("[push] change not saved:", error)
      toast(FOLLOW_NOT_SAVED, "destructive")
    } finally {
      setIsSaving(false)
    }
  }

  const start = () =>
    saveChange(async () => {
      const saved = await follow(target)
      if (!saved.some(({ kind, id }) => kind === target.kind && id === target.id)) {
        toast("This page can't be followed any more.", "destructive")
        return
      }
      await showConfirmation(target.title).catch((error: unknown) => console.error("[push] confirmation not shown:", error))
      toast("Alerts are on for this page", "success")
    })

  const end = () =>
    saveChange(async () => {
      await stop(target)
      toast("Alerts stopped for this page", "default", { label: "Undo", onClick: start })
    })

  const press = () => {
    if (following) return end()
    if (isFull) return toast(`You follow ${MAX_FOLLOWS} pages, the most possible. Stop one to follow this.`, "destructive")
    if (pushSupport() === "ready" && Notification.permission === "granted") return start()
    setIsSheetOpen(true)
  }

  const following = isFollowing(target)
  const Icon = isSaving ? Loader2 : following ? BellRing : Bell
  return (
    <>
      <button
        type="button"
        onClick={press}
        disabled={isSaving}
        aria-label={following ? "Following. Stop alerts for this page" : "Follow: get alerts for this page"}
        className={cn("cj-btn cj-btn-outline disabled:opacity-60", following && "!border-foreground", className)}
      >
        <Icon className={cn("h-4 w-4", isSaving && "animate-spin motion-reduce:animate-none")} aria-hidden />
        {following ? "Following" : "Follow"}
      </button>
      <FollowSheet kind={target.kind} open={isSheetOpen} onOpenChange={setIsSheetOpen} onAllowed={start} />
    </>
  )
}
