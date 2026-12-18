"use client"

import { useState, useEffect, useRef } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

interface Heading {
  level: 2 | 3
  text: string
  id: string
}

export function TableOfContents({ className }: { className?: string }) {
  const [headings, setHeadings] = useState<Heading[]>([])
  const [active, setActive] = useState<string>("")
  const [collapsed, setCollapsed] = useState(false)
  const observerRef = useRef<IntersectionObserver | null>(null)

  useEffect(() => {
    const article = document.querySelector("[data-article-body]")
    if (!article) return

    const items: Heading[] = []
    article.querySelectorAll("h2, h3").forEach((h) => {
      const text = h.textContent?.trim()
      if (!text || text.length > 100) return
      const id = h.id || text.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80)
      if (!h.id) h.id = id
      items.push({ level: h.tagName === "H3" ? 3 : 2, text, id })
    })
    setHeadings(items)
    if (items.length < 2) return

    const els = Array.from(article.querySelectorAll("h2, h3"))

    observerRef.current = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive((entry.target as HTMLElement).id || entry.target.textContent?.trim() || "")
          }
        }
      },
      { rootMargin: "-15% 0px -70% 0px", threshold: 0 }
    )
    els.forEach((el) => observerRef.current?.observe(el))

    return () => observerRef.current?.disconnect()
  }, [])

  if (headings.length < 2) return null

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })
    try {
      history.replaceState(null, "", `#${id}`)
    } catch { /* ignore */ }
  }

  return (
    <nav aria-label="On this page" className={cn("cj-card", className)}>
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((v) => !v)}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-5 py-3 font-semibold text-foreground"
      >
        On this page
        <ChevronDown className={cn("h-5 w-5 text-muted-foreground transition-transform", !collapsed && "rotate-180")} aria-hidden />
      </button>
      {!collapsed && (
        <ul className="max-h-[50vh] overflow-y-auto px-2 pb-3">
          {headings.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => scrollTo(h.id)}
                aria-current={active === h.id ? "true" : undefined}
                className={cn(
                  "cj-row min-h-10 w-full px-3 py-2 text-left text-sm leading-snug",
                  h.level === 3 && "!pl-7",
                  active === h.id ? "bg-[var(--cj-surface-2)] font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {h.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
