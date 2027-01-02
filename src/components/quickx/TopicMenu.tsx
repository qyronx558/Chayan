"use client"

import Link from "next/link"
import { Menu } from "lucide-react"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

interface MenuLink {
  label: string
  href: string
}

export interface MenuEntry extends MenuLink {
  children: MenuLink[]
}

function MenuItem({ label, href }: MenuLink) {
  return (
    <SheetClose asChild>
      <Link prefetch={false} href={href}>
        {label}
      </Link>
    </SheetClose>
  )
}

/** The phone menu. Wider screens show the main topics under the masthead. */
export function TopicMenu({ links }: { links: MenuEntry[] }) {
  return (
    <Sheet>
      <SheetTrigger className="qx-icon-btn md:hidden" aria-label="Open menu">
        <Menu className="h-5 w-5" aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" aria-describedby={undefined} className="qx-menu overflow-y-auto">
        <SheetTitle>Topics</SheetTitle>
        <ul>
          {links.map(({ label, href, children }) => (
            <li key={href}>
              <MenuItem label={label} href={href} />
              {children.length > 0 && (
                <ul>
                  {children.map((child) => (
                    <li key={child.href}>
                      <MenuItem {...child} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  )
}
