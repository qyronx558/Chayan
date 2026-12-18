"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckCircle2, CircleAlert, Loader2, MailX } from "lucide-react"

/** Confirms before unsubscribing, so a link scanner opening the page changes nothing. */
export function UnsubscribeCard({ email, query }: { email: string | null; query: string }) {
  const [state, setState] = useState<"ask" | "busy" | "done" | "failed">("ask")

  async function unsubscribe() {
    setState("busy")
    const res = await fetch(`/api/newsletter/unsubscribe?${query}`, { method: "POST" }).catch(() => null)
    setState(res?.ok ? "done" : "failed")
  }

  const Icon = !email ? CircleAlert : state === "done" ? CheckCircle2 : MailX
  return (
    <div className="cj-card w-full max-w-[440px] p-8 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--cj-surface-2)] text-foreground">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      {!email ? (
        <>
          <h1 className="cj-h2 mt-5">This link does not work</h1>
          <p className="mt-2 text-muted-foreground">It may have been cut short. Use the Unsubscribe link at the bottom of any of our emails.</p>
        </>
      ) : state === "done" ? (
        <>
          <h1 className="cj-h2 mt-5">You are unsubscribed</h1>
          <p className="mt-2 text-muted-foreground">
            We will stop sending alert emails to <strong className="break-all text-foreground">{email}</strong>.
          </p>
        </>
      ) : (
        <>
          <h1 className="cj-h2 mt-5">Stop alert emails?</h1>
          <p className="mt-2 text-muted-foreground">
            <strong className="break-all text-foreground">{email}</strong> will no longer get new jobs, results and admit cards by email.
          </p>
          {state === "failed" && (
            <p role="alert" className="mt-4 text-sm font-medium text-brick">
              That did not work. Please try again.
            </p>
          )}
          <button type="button" onClick={unsubscribe} disabled={state === "busy"} className="cj-btn cj-btn-primary mt-6 w-full disabled:opacity-60">
            {state === "busy" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Unsubscribe
          </button>
        </>
      )}
      <Link href="/" className="cj-link mt-4 min-h-11 justify-center">
        Back to ChayanJobs
      </Link>
    </div>
  )
}
