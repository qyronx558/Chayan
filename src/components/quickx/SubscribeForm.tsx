"use client"

import { useState, type FormEvent } from "react"

const UNREACHABLE = "We could not reach the server. Check your connection and try again."

async function subscribe(email: string): Promise<string | null> {
  try {
    const response = await fetch("/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })
    if (response.ok) return null
    const body = await response.json().catch(() => null)
    return typeof body?.error === "string" ? body.error : UNREACHABLE
  } catch {
    return UNREACHABLE
  }
}

export function SubscribeForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle")
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get("email")).trim()
    setError(null)
    setStatus("sending")
    const failure = await subscribe(email)
    setError(failure)
    setStatus(failure ? "idle" : "done")
  }

  if (status === "done") return <p role="status">You are on the list. Look for our next email.</p>

  return (
    <form onSubmit={submit} className="qx-subscribe">
      <label htmlFor="subscribe-email">Email address</label>
      <div>
        <input id="subscribe-email" name="email" type="email" autoComplete="email" maxLength={254} required aria-invalid={error !== null} aria-describedby={error ? "subscribe-error" : undefined} />
        <button type="submit" disabled={status === "sending"} className="qx-btn qx-btn-solid">
          {status === "sending" ? "Sending…" : "Subscribe"}
        </button>
      </div>
      {error && (
        <p id="subscribe-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
