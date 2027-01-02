import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHead } from "@/components/quickx/PageHead"
import { StoryList } from "@/components/quickx/StoryList"
import { QUICKX, readTagSlug, tagUrl } from "@/lib/quickx/brand"
import { pageMetadata } from "@/lib/quickx/metadata"
import { loadTaggedStories } from "@/lib/quickx/stories"

export const revalidate = 86400

export function generateStaticParams(): { tag: string }[] {
  return []
}

interface TagProps {
  params: Promise<{ tag: string }>
}

const MIN_STORIES_FOR_SEARCH = 3

async function loadTagPage({ params }: TagProps) {
  return loadTaggedStories(readTagSlug((await params).tag))
}

export async function generateMetadata(props: TagProps): Promise<Metadata> {
  const tagged = await loadTagPage(props)
  if (!tagged) return {}
  return pageMetadata({
    title: tagged.tag,
    description: `${QUICKX.name} stories about ${tagged.tag}.`,
    path: tagUrl(tagged.tag),
    isHidden: tagged.stories.length < MIN_STORIES_FOR_SEARCH,
  })
}

export default async function TagPage(props: TagProps) {
  const tagged = await loadTagPage(props)
  if (!tagged) notFound()
  const { tag, stories } = tagged
  return (
    <div className="qx-container qx-main">
      <PageHead title={tag} trail={[{ label: tag, href: tagUrl(tag) }]} />
      <StoryList stories={stories} />
    </div>
  )
}
