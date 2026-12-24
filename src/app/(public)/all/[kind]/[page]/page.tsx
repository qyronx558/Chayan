import "@/app/landing.css"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { cleanTitle } from "@/lib/card-helpers"
import { archivePath, isListingKind, LISTINGS, loadArchivePage } from "@/lib/listing/archive"
import type { ListingKind } from "@/lib/listing/initial"

export const revalidate = 21600

export function generateStaticParams(): { kind: string; page: string }[] {
  return []
}

type Props = { params: Promise<{ kind: string; page: string }> }

async function readParams(params: Props["params"]): Promise<{ kind: ListingKind; page: number }> {
  const { kind, page } = await params
  if (!isListingKind(kind) || !/^[1-9]\d{0,4}$/.test(page)) notFound()
  return { kind, page: Number(page) }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind, page } = await readParams(params)
  const { label } = LISTINGS[kind]
  return {
    title: `All ${label.toLowerCase()}, page ${page}`,
    description: `Every post in ${label.toLowerCase()} on ChayanJobs, newest first. Page ${page}.`,
  }
}

export default async function ArchivePage({ params }: Props) {
  const { kind, page } = await readParams(params)
  const { rows, total, totalPages } = await loadArchivePage(kind, page)
  if (rows.length === 0) notFound()
  const { label, detailPrefix } = LISTINGS[kind]

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container pb-16 pt-5 sm:pt-8">
        <BreadcrumbNav className="mb-5" segments={[{ label, href: `/${kind}` }, { label: `Page ${page}`, href: archivePath(kind, page) }]} />
        <h1 className="cj-title">All {label.toLowerCase()}</h1>
        <p className="mt-1 text-muted-foreground">
          {total.toLocaleString("en-IN")} posts, newest first. Page {page} of {totalPages}.
        </p>
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {rows.map((row) => (
            <li key={row.slug} className="min-w-0">
              <Link href={`${detailPrefix}/${row.slug}`} prefetch={false} className="cj-card cj-card-link block h-full p-4">
                <span className="cj-h3 line-clamp-2 text-foreground">{cleanTitle(row.title)}</span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">{row.organisation}</span>
              </Link>
            </li>
          ))}
        </ul>
        <PageLinks kind={kind} current={page} last={totalPages} />
      </div>
    </div>
  )
}

/** Links every page, so no post is more than three clicks from its list. */
function PageLinks({ kind, current, last }: { kind: ListingKind; current: number; last: number }) {
  if (last < 2) return null
  return (
    <nav aria-label="Pages" className="mt-8 flex flex-wrap gap-2">
      {Array.from({ length: last }, (_, index) => index + 1).map((page) => (
        <Link
          key={page}
          href={archivePath(kind, page)}
          prefetch={false}
          aria-label={`Page ${page}`}
          aria-current={page === current ? "page" : undefined}
          className={`cj-chip min-h-11 min-w-11 justify-center tabular-nums ${page === current ? "!border-foreground font-semibold" : ""}`}
        >
          {page}
        </Link>
      ))}
    </nav>
  )
}
