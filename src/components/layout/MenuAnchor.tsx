"use client"

import type { ComponentProps } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

/**
 * A menu link that also works when it only changes the filters of the page you
 * are on. Job lists read their filters when they open, so that case needs a real page load.
 */
export function MenuAnchor({ href, prefetch, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const pathname = usePathname()
  const isSamePage = href.split("?")[0] === pathname
  return isSamePage ? <a href={href} {...props} /> : <Link href={href} prefetch={prefetch} {...props} />
}
