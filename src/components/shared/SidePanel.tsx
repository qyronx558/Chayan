"use client"

import type { ReactNode } from "react"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

/** Helper that opens beside the page, so the visitor keeps their place. */
export function SidePanel({ title, trigger, children }: { title: string; trigger: ReactNode; children: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="right" aria-describedby={undefined} className="cj-home cj-soft w-full overflow-y-auto border-[var(--cj-border)] p-6 sm:max-w-md">
        <SheetTitle className="cj-h2 pr-10">{title}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  )
}
