import { Suspense, type ReactNode } from "react"
import Link from "next/link"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { InitialListingProvider } from "@/components/providers/InitialListing"
import { cleanTitle } from "@/lib/card-helpers"
import { renderVersion } from "@/lib/data-version"
import { archivePath, LISTINGS } from "@/lib/listing/archive"
import { loadFirstPage, type FirstPageFilters } from "@/lib/listing/first-page"
import type { InitialListing, ListingKind } from "@/lib/listing/initial"
import { formatDate } from "@/lib/utils"

interface ListingPageProps {
  kind: ListingKind
  heading: string
  intro?: string
  /** The filters the list starts with, exactly as it sends them to its API. */
  filters?: FirstPageFilters
  /** The interactive list. */
  children: ReactNode
}

/** Loads the first rows with the page, so the HTML itself lists the posts, then hands them to the interactive list. */
export async function ListingPage({ kind, heading, intro, filters = {}, children }: ListingPageProps) {
  const initial = await loadFirstPage(kind, filters)
  return (
    <DataVersionProvider version={renderVersion()}>
      <InitialListingProvider initial={initial}>
        <Suspense fallback={<StaticList kind={kind} heading={heading} intro={intro} initial={initial} />}>{children}</Suspense>
      </InitialListingProvider>
      {initial !== null && initial.total > 0 && (
        <div className="cj-home cj-soft text-foreground">
          <div className="cj-container pb-10">
            <Link prefetch={false} href={archivePath(kind, 1)} className="cj-link inline-flex min-h-11 items-center">
              Browse all {LISTINGS[kind].label.toLowerCase()} page by page
            </Link>
          </div>
        </div>
      )}
    </DataVersionProvider>
  )
}

interface ListedPost {
  id: string
  slug: string
  title: string
  department?: { name: string }
  company?: { name: string }
  lastDate?: string | null
}

/** What readers see until the list's own code has loaded, and what crawlers read. */
function StaticList({ kind, heading, intro, initial }: Pick<ListingPageProps, "kind" | "heading" | "intro"> & { initial: InitialListing | null }) {
  const posts = (initial?.items ?? []) as ListedPost[]
  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container pb-16 pt-6 sm:pt-10">
        <h1 className="cj-title text-foreground">{heading}</h1>
        {intro && <p className="mt-1 max-w-2xl text-muted-foreground">{intro}</p>}
        <p className="mb-3 mt-6 text-muted-foreground" role="status">
          {initial ? `${initial.total.toLocaleString("en-IN")} posts` : "Loading"}
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {posts.map((post) => (
            <li key={post.id} className="min-w-0">
              <Link prefetch={false} href={`${LISTINGS[kind].detailPrefix}/${post.slug}`} className="cj-card cj-card-link block h-full p-4 sm:p-5">
                <span className="cj-h3 line-clamp-2 text-foreground">{cleanTitle(post.title)}</span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                  {[post.department?.name ?? post.company?.name, post.lastDate && `Last date ${formatDate(post.lastDate)}`].filter(Boolean).join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
