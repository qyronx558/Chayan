/* eslint-disable @next/next/no-img-element */
"use client"

import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import type { FeaturedSlideItem } from "@/components/featured/FeaturedSlideView"
import { FEATURED_TYPE_BADGES } from "@/lib/featured"
import { SectionHeader, useFeed } from "./shared"

function featuredHref(item: FeaturedSlideItem) {
  const href = item.linkUrl || item.ctaUrl || "/jobs"
  return href.startsWith("/") || href.startsWith("http") ? href : `https://${href}`
}

const toItem = (raw: Record<string, unknown>) => raw as unknown as FeaturedSlideItem

/** The editors' picks, then major open jobs. Hidden when there is nothing to show. */
export function Featured() {
  const items = useFeed("/api/featured/home", toItem)
  if (!items || items.length === 0) return null

  return (
    <section className="cj-section pt-0 sm:pt-0">
      <div className="cj-container">
        <SectionHeader title="Featured" subtitle="Important notifications and major openings you can apply to now." />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => {
            const href = featuredHref(item)
            const external = href.startsWith("http")
            return (
              <li key={item.id}>
                <Link prefetch={false}
                  href={href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  className="cj-card cj-card-link group flex h-full flex-col overflow-hidden"
                >
                  {item.image && (
                    <div className="aspect-[16/9] overflow-hidden bg-paper-2">
                      <img src={item.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <span className="cj-small font-medium text-muted-foreground">
                      {item.badge || FEATURED_TYPE_BADGES[item.type] || "Featured"}
                    </span>
                    <span className="cj-h3 mt-1 line-clamp-2 text-foreground">{item.title}</span>
                    {item.organization && (
                      <span className="cj-small mt-1 truncate text-muted-foreground">{item.organization}</span>
                    )}
                    <span className="cj-link mt-auto pt-4">
                      {item.ctaLabel || "View details"}
                      <ArrowUpRight className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
