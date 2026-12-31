"use client"

import type { ReactNode } from "react"
import { useSession } from "next-auth/react"
import { cn } from "@/lib/utils"
import { SearchBar } from "@/components/home/SearchBar"
import { JobGlobe } from "@/components/home/globe/JobGlobe"

function greeting(hour: number) {
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

/**
 * Hero: one line and the search box first, then the main shortcuts (`children`). The jobs globe sits beside them on wide screens.
 * Signed in: "Good evening, Priya." Signed out: "Find what's next."
 * The line stays invisible while the session loads so it never swaps in front of the reader.
 */
export function Hero({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession()
  const firstName = session?.user?.name?.trim().split(/\s+/)[0]

  const title =
    status === "authenticated" && firstName
      ? `${greeting(new Date().getHours())}, ${firstName}.`
      : "Find what’s next."

  return (
    <section className="border-b border-[var(--cj-border)]">
      <div className="cj-container grid items-center gap-10 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-8">
        <div className="min-w-0">
          <h1
            className={cn(
              "cj-h1 text-foreground transition-opacity duration-300 max-lg:text-center",
              status === "loading" ? "opacity-0" : "opacity-100"
            )}
          >
            {title}
          </h1>
          {/* z-index keeps live suggestions above the shortcuts and the globe */}
          <SearchBar embedded tone="light" align="left" className="relative z-40 mt-4" />
          {children}
        </div>
        <JobGlobe />
      </div>
    </section>
  )
}
