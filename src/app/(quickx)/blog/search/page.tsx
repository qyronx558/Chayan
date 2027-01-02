import type { Metadata } from "next"
import { PageHead } from "@/components/quickx/PageHead"
import { SearchForm } from "@/components/quickx/SearchForm"
import { StoryList } from "@/components/quickx/StoryList"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"
import { pageMetadata } from "@/lib/quickx/metadata"
import { searchStories } from "@/lib/quickx/stories"

export const metadata: Metadata = pageMetadata({
  title: "Search",
  description: `Search the stories on ${QUICKX.name}.`,
  path: blogUrl("/search"),
  isHidden: true,
})

const MIN_QUERY_LENGTH = 2
const MAX_QUERY_LENGTH = 100

function readQuery(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value
  return (first ?? "").trim().slice(0, MAX_QUERY_LENGTH)
}

async function Results({ query }: { query: string }) {
  if (query.length < MIN_QUERY_LENGTH) return <p>Type at least {MIN_QUERY_LENGTH} letters to search.</p>
  const { stories, total } = await searchStories(query)
  if (total === 0) return <p>Nothing matches “{query}”. Check the spelling, or try one shorter word.</p>
  return (
    <>
      <p className="qx-label mb-4">
        {total > stories.length ? `Showing the newest ${stories.length} of ${total} stories` : `${total} ${total === 1 ? "story" : "stories"}`} for “{query}”
      </p>
      <StoryList stories={stories} />
    </>
  )
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const query = readQuery((await searchParams).q)
  return (
    <div className="qx-container qx-main">
      <PageHead title="Search" trail={[{ label: "Search", href: blogUrl("/search") }]} />
      <SearchForm id="page-search" query={query} className="mb-8" />
      {query && <Results query={query} />}
    </div>
  )
}
