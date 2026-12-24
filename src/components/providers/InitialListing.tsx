"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { InitialListing } from "@/lib/listing/initial"

const InitialListingContext = createContext<InitialListing | null>(null)

export function InitialListingProvider({ initial, children }: { initial: InitialListing | null; children: ReactNode }) {
  return <InitialListingContext.Provider value={initial}>{children}</InitialListingContext.Provider>
}

/** The rows that came with the page, if they answer exactly this list and these filters. */
export function useInitialListing(endpoint: string, filterKey: string): InitialListing | null {
  const initial = useContext(InitialListingContext)
  return initial?.endpoint === endpoint && initial.filterKey === filterKey ? initial : null
}
