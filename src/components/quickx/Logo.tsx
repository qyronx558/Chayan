import Link from "next/link"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"

/** The wordmark: "Quick" in ink, the X reversed out of a green block. */
export function Logo() {
  return (
    <Link href={blogUrl()} className="qx-logo" aria-label={`${QUICKX.name} home`}>
      Quick<span>X</span>
    </Link>
  )
}
