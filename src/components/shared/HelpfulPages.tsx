import Link from "next/link"
import { SectionHeader } from "@/components/home/landing/shared"
import { KIND_STYLE } from "@/components/search/search-kinds"
import { helpfulPages } from "@/lib/helpful-pages"
import type { SearchKind } from "@/lib/search-types"

/** Our own guides and tools for the reader of this kind of post. */
export function HelpfulPages({ kind }: { kind: SearchKind }) {
  const pages = helpfulPages(kind)
  if (pages.length === 0) return null
  return (
    <section className="mt-12 print:hidden">
      <SectionHeader title="Guides that help with this" className="mb-4" />
      <ul className="grid gap-3 sm:gap-4 md:grid-cols-2">
        {pages.map((page) => {
          const { icon: Icon, tint } = KIND_STYLE[page.kind]
          return (
            <li key={page.url} className="min-w-0">
              <Link prefetch={false} href={page.url} className="cj-card cj-card-link flex h-full items-start gap-3.5 p-4">
                <span data-tint={tint} className="cj-tint flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border" aria-hidden>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="cj-h3 line-clamp-2 text-foreground">{page.title}</span>
                  <span className="mt-0.5 block truncate text-sm text-muted-foreground">{page.secondary}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
