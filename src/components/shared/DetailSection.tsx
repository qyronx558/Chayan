"use client"

import type { ReactNode } from "react"
import { useActiveSection } from "@/components/shared/useActiveSection"

/** One titled card on a detail page. */
export function DetailSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="cj-card scroll-mt-44 p-5 sm:p-7 lg:scroll-mt-32">
      <h2 className="text-lg font-bold tracking-[-0.015em] text-foreground">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Chips that jump between the sections and stay visible while reading. */
export function DetailSectionNav({ label, sections }: { label: string; sections: { id: string; label: string }[] }) {
  const active = useActiveSection(sections.map((s) => s.id)) ?? sections[0]?.id
  if (sections.length < 3) return null
  return (
    <nav aria-label={label} className="sticky top-28 z-30 -mx-4 bg-background px-4 py-2 print:hidden sm:mx-0 sm:px-0 lg:top-16">
      <ul className="cj-scroll flex gap-2 overflow-x-auto py-1">
        {sections.map((s) => (
          <li key={s.id} className="shrink-0">
            <button
              type="button"
              onClick={() => document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              aria-current={active === s.id ? "true" : undefined}
              className="cj-chip !h-10"
            >
              {s.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
