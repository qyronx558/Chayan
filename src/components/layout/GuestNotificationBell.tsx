"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useUnseenNotices } from "@/hooks/useUnseenNotices"
import { BellIcon, bellLabel } from "./BellIcon"

export function GuestNotificationBell({ isSignedOut }: { isSignedOut: boolean }) {
  const unseen = useUnseenNotices(isSignedOut)
  return (
    <Button variant="ghost" size="icon" asChild className="relative rounded-full text-muted-foreground hover:text-foreground">
      <Link href="/notifications" aria-label={bellLabel(unseen)} title={bellLabel(unseen)}>
        <BellIcon unreadCount={unseen} />
      </Link>
    </Button>
  )
}
