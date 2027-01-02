import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHead } from "@/components/quickx/PageHead"
import { Pager } from "@/components/quickx/Pager"
import { StoryList } from "@/components/quickx/StoryList"
import { QUICKX, topicUrl } from "@/lib/quickx/brand"
import { pageMetadata, withPageNumber } from "@/lib/quickx/metadata"
import { parsePageSegments } from "@/lib/quickx/paging"
import { loadStoryPage, loadTopic } from "@/lib/quickx/stories"

export const revalidate = 86400

export function generateStaticParams(): { categorySlug: string; page: string[] }[] {
  return []
}

interface TopicProps {
  params: Promise<{ categorySlug: string; page?: string[] }>
}

async function readAddress({ params }: TopicProps) {
  const { categorySlug, page: segments } = await params
  const page = parsePageSegments(segments)
  const topic = page ? await loadTopic(categorySlug) : null
  return page && topic ? { page, topic } : null
}

export async function generateMetadata(props: TopicProps): Promise<Metadata> {
  const address = await readAddress(props)
  if (!address) return {}
  const { page, topic } = address
  return pageMetadata({
    title: withPageNumber(topic.name, page),
    description: topic.description ?? `${topic.name}: articles and guides from ${QUICKX.name}.`,
    path: topicUrl(topic.slug, page),
  })
}

export default async function TopicPage(props: TopicProps) {
  const address = await readAddress(props)
  if (!address) notFound()
  const { page, topic } = address
  const { stories, pages } = await loadStoryPage(page, { categoryId: topic.id })
  if (page > pages || stories.length === 0) notFound()
  return (
    <div className="qx-container qx-main">
      <PageHead title={topic.name} text={topic.description} trail={[{ label: topic.name, href: topicUrl(topic.slug) }]} />
      <StoryList stories={stories} showTopic={false} />
      <Pager page={page} pages={pages} urlOf={(target) => topicUrl(topic.slug, target)} />
    </div>
  )
}
