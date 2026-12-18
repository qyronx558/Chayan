"use client"

import Link from "next/link"
import { useSession } from "next-auth/react"
import { BellRing } from "lucide-react"

/** Closing band: one reason to sign up, one primary action. */
export function CallToAction() {
  const { data: session } = useSession()

  return (
    <section className="cj-section pt-0 sm:pt-0">
      <div className="cj-container">
        <div className="cj-card flex flex-col items-start gap-6 p-6 sm:p-10 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <span className="cj-tile h-12 w-12">
              <BellRing className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="cj-h2 text-foreground">Never miss a last date</h2>
              <p className="mt-1 max-w-lg text-muted-foreground">
                Save jobs, track your applications and get alerts before forms close. Free, always.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            {session?.user ? (
              <Link href="/bookmarks" className="cj-btn cj-btn-primary">
                Go to saved jobs
              </Link>
            ) : (
              <>
                <Link href="/register" className="cj-btn cj-btn-primary">
                  Create free account
                </Link>
                <Link href="/login" className="cj-btn cj-btn-outline">
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
