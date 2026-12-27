import { Bell, BellRing } from "lucide-react"

const MAX_SHOWN = 9

const shortCount = (count: number) => (count > MAX_SHOWN ? `${MAX_SHOWN}+` : String(count))

export function bellLabel(unreadCount: number): string {
  if (unreadCount === 0) return "Notifications"
  return `${shortCount(unreadCount)} new ${unreadCount === 1 ? "notification" : "notifications"}`
}

/** The header bell: red, with a number, while something is unread. The parent must be `relative`. */
export function BellIcon({ unreadCount }: { unreadCount: number }) {
  if (unreadCount === 0) return <Bell className="h-5 w-5" />
  return (
    <>
      <BellRing className="h-5 w-5 text-brick" />
      <span
        aria-hidden
        className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brick px-1 text-[0.6875rem] font-bold leading-none tabular-nums text-brick-ink ring-2 ring-background"
      >
        {shortCount(unreadCount)}
      </span>
    </>
  )
}
