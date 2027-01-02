import type { ReactNode } from "react"
import Link from "next/link"
import { NoAds } from "@/components/ads/NoAds"
import { blogUrl } from "@/lib/quickx/brand"
import { SearchForm } from "./SearchForm"

/** A page without a story: not found or failed. It never carries ads. */
export function EmptyPage({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="qx-container qx-main">
      <NoAds />
      <header className="qx-page-head">
        <h1>{title}</h1>
        <p>{text}</p>
      </header>
      <SearchForm id="empty-search" />
      <div className="mt-6 flex flex-wrap gap-3">
        {children}
        <Link href={blogUrl()} className="qx-btn">
          Go to the front page
        </Link>
      </div>
    </div>
  )
}
