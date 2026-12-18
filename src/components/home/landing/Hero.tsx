"use client"

import { useSession } from "next-auth/react"
import { cn } from "@/lib/utils"
import { SearchBar } from "@/components/home/SearchBar"

function greeting(hour: number) {
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

/**
 * Centered hero: one line and the search box.
 * Signed in: "Good evening, Priya." Signed out: "Find what's next."
 * The line stays invisible while the session loads so it never swaps in front of the reader.
 */
export function Hero() {
  const { data: session, status } = useSession()
  const firstName = session?.user?.name?.trim().split(/\s+/)[0]

  const title =
    status === "authenticated" && firstName
      ? `${greeting(new Date().getHours())}, ${firstName}.`
      : "Find what’s next."

  return (
    <section className="border-b border-[var(--cj-border)]">
      <div className="cj-container flex flex-col items-center pb-16 pt-14 text-center sm:pb-24 sm:pt-24">
        <h1
          className={cn(
            "cj-h1 max-w-3xl text-foreground transition-opacity duration-300",
            status === "loading" ? "opacity-0" : "opacity-100"
          )}
        >
          {title}
        </h1>

        {/* z-index keeps live suggestions above the sections that follow */}
        <div className="relative z-40 mt-8 w-full max-w-2xl sm:mt-10">
          <SearchBar embedded tone="light" align="center" />
        </div>
      </div>
    </section>
  )
}
