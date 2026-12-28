import Link from "next/link"
import { SectionHeader } from "@/components/home/landing/shared"
import { KIND_STYLE } from "@/components/search/search-kinds"
import { cleanTitle } from "@/lib/card-helpers"
import { relatedContent } from "@/lib/related-content"
import { SEARCH_KIND_META, type SearchKind } from "@/lib/search-types"

/** Pages about the same thing. Shows nothing when there are none. */
export async function RelatedContent({ kind, id, shownSlugs = [] }: { kind: SearchKind; id: string; shownSlugs?: string[] }) {
  const hits = await relatedContent(kind, id, shownSlugs)
  if (hits.length === 0) return null
  return (
    <section className="mt-12 print:hidden">
      <SectionHeader title="Related on ChayanJobs" className="mb-4" />
      <ul className="grid gap-3 sm:gap-4 md:grid-cols-2">
        {hits.map((hit) => {
          const { icon: Icon, tint } = KIND_STYLE[hit.kind]
          return (
            <li key={`${hit.kind}:${hit.id}`} className="min-w-0">
              <Link prefetch={false} href={hit.href} className="cj-card cj-card-link flex h-full items-start gap-3.5 p-4">
                <span data-tint={tint} className="cj-tint flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border" aria-hidden>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="cj-h3 line-clamp-2 text-foreground">{cleanTitle(hit.title)}</span>
                  <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                    {[SEARCH_KIND_META[hit.kind].singular, hit.subtitle].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
