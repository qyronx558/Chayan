"use client"

import Link from "next/link"
import { Menu } from "lucide-react"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { blogUrl, latestUrl, topicUrl } from "@/lib/quickx/brand"

/** The phone menu. Wider screens show the same links under the masthead. */
export function TopicMenu({ topics }: { topics: { name: string; slug: string }[] }) {
  const links = [
    { label: "Front page", href: blogUrl() },
    { label: "Latest", href: latestUrl() },
    ...topics.map(({ name, slug }) => ({ label: name, href: topicUrl(slug) })),
  ]
  return (
    <Sheet>
      <SheetTrigger className="qx-icon-btn md:hidden" aria-label="Open menu">
        <Menu className="h-5 w-5" aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" aria-describedby={undefined} className="qx-menu">
        <SheetTitle>Topics</SheetTitle>
        <ul>
          {links.map(({ label, href }) => (
            <li key={href}>
              <SheetClose asChild>
                <Link prefetch={false} href={href}>
                  {label}
                </Link>
              </SheetClose>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  )
}
