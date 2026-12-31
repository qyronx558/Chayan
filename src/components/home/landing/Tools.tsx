import Link from "next/link"
import { TOOL_ICONS, TOOL_TINTS } from "@/components/tools/tool-icons"
import { TOOL_PAGES } from "@/lib/tools/catalog"
import { SectionHeader } from "./shared"

/** One row; the rest are a tap away on the tools page. */
const SHOWN_TOOLS = 4

export function Tools() {
  return (
    <section className="cj-section pt-0 sm:pt-0">
      <div className="cj-container">
        <SectionHeader title="Free tools for your application" href="/tools" linkLabel="All tools" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TOOL_PAGES.slice(0, SHOWN_TOOLS).map(({ slug, title, summary }) => {
            const Icon = TOOL_ICONS[slug]
            return (
              <li key={slug}>
                <Link href={`/tools/${slug}`} data-tint={TOOL_TINTS[slug]} className="cj-card cj-card-link flex h-full flex-col p-5">
                  <span className="cj-tint flex h-11 w-11 items-center justify-center rounded-[12px] border">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="cj-h3 mt-4 text-foreground">{title}</span>
                  <span className="cj-small mt-1 text-muted-foreground">{summary}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
