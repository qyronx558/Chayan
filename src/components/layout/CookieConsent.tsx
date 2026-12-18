"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { applyConsent, readConsent, saveConsent, type ConsentChoice } from "@/lib/ads/consent"

const SHOW_AFTER_MS = 1000

function whenGoogleMessageIsNotInCharge(show: () => void): void {
  if (typeof window.__tcfapi !== "function") return show()
  window.__tcfapi("addEventListener", 2, (data, success) => {
    if (!success || !data?.gdprApplies) show()
  })
}

export function CookieConsent() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (readConsent(localStorage)) return
    const timer = setTimeout(() => whenGoogleMessageIsNotInCharge(() => setVisible(true)), SHOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  function choose(choice: ConsentChoice) {
    saveConsent(localStorage, choice)
    applyConsent(window, choice)
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div
      data-cookie-banner
      role="dialog"
      aria-label="Cookie choices"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-rule bg-background px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] dark:border-ink dark:bg-ink"
    >
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex-1 text-sm text-foreground dark:text-muted-foreground">
          We use cookies to measure traffic and to show ads that keep ChayanJobs free. Accept to allow
          analytics and personalised ads, or decline to turn analytics off and see only non-personalised
          ads. Read our{" "}
          <Link href="/cookie-policy" className="text-brick underline hover:text-brick dark:text-brick">
            Cookie Policy
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-brick underline hover:text-brick dark:text-brick">
            Privacy Policy
          </Link>
          .
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => choose("declined")}>
            Decline
          </Button>
          <Button size="sm" onClick={() => choose("accepted")}>
            Accept
          </Button>
          <button
            onClick={() => setVisible(false)}
            className="ml-1 text-muted-foreground hover:text-foreground"
            aria-label="Close without choosing"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
