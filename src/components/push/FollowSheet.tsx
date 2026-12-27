"use client"

import { useState } from "react"
import Link from "next/link"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { askPermission, pushSupport, type FollowTarget, type PushSupport } from "@/lib/push/client"

const NEWS: Record<FollowTarget["kind"], string[]> = {
  job: ["The admit card, answer key or result is out", "The last date or other details change", "The form closes in 3 days or less"],
  exam: ["The date you are waiting for arrives: we tell you when it is out"],
}

interface Props {
  kind: FollowTarget["kind"]
  open: boolean
  onOpenChange: (open: boolean) => void
  onAllowed: () => void
}

/** Explains the alerts before the browser asks: a visitor who says no there can't be asked again. */
export function FollowSheet({ kind, open, onOpenChange, onAllowed }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" aria-describedby={undefined} className="cj-home cj-soft w-full overflow-y-auto border-[var(--cj-border)] p-6 sm:max-w-md">
        <SheetTitle className="cj-h2 pr-10">Get alerts on this device</SheetTitle>
        <p className="mt-3 text-foreground">We send a notification when:</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-foreground">
          {NEWS[kind].map((news) => <li key={news}>{news}</li>)}
        </ul>
        <p className="mt-4 text-muted-foreground">Free, and no account needed. Alerts usually arrive within a few hours of the official release.</p>
        <NextStep onClose={() => onOpenChange(false)} onAllowed={onAllowed} />
        <p className="cj-small mt-6 text-muted-foreground">
          Stop at any time in <Link href="/following" className="underline underline-offset-2">Following</Link>. See our <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
        </p>
      </SheetContent>
    </Sheet>
  )
}

function NextStep({ onClose, onAllowed }: { onClose: () => void; onAllowed: () => void }) {
  const [support, setSupport] = useState<PushSupport>(pushSupport)

  const allow = async () => {
    if (await askPermission()) {
      onClose()
      onAllowed()
    } else {
      setSupport(pushSupport())
    }
  }

  if (support !== "ready") return <PushHelp support={support} />
  return (
    <div className="mt-6 flex flex-wrap gap-2">
      <button type="button" onClick={allow} className="cj-btn cj-btn-primary">Turn on alerts</button>
      <button type="button" onClick={onClose} className="cj-btn cj-btn-outline">Not now</button>
    </div>
  )
}

function PushHelp({ support }: { support: Exclude<PushSupport, "ready"> }) {
  return (
    <div role="status" className="mt-6 border-t border-[var(--cj-border)] pt-5 text-foreground">
      {support === "needs-home-screen" && (
        <>
          <p className="font-semibold">On iPhone and iPad, add ChayanJobs to your home screen first</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>Tap the Share button in Safari.</li>
            <li>Choose “Add to Home Screen”.</li>
            <li>Open ChayanJobs from your home screen, find this page and tap Follow.</li>
          </ol>
        </>
      )}
      {support === "blocked" && (
        <>
          <p className="font-semibold">Notifications are blocked for ChayanJobs</p>
          <p className="mt-2">Open your browser’s site settings for this page, set Notifications to Allow, then tap Follow again.</p>
        </>
      )}
      {support === "unsupported" && (
        <>
          <p className="font-semibold">This browser can’t show alerts</p>
          <p className="mt-2">If you opened this page inside another app, such as Instagram or Telegram, open it in Chrome instead and tap Follow there.</p>
        </>
      )}
    </div>
  )
}
