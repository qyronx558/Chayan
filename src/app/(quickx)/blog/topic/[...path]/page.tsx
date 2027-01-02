import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { PageHead } from "@/components/quickx/PageHead"
import { Pager } from "@/components/quickx/Pager"
import { StoryList } from "@/components/quickx/StoryList"
import { SubtopicLinks } from "@/components/quickx/SubtopicLinks"
import { QUICKX, topicUrl } from "@/lib/quickx/brand"
import { pageMetadata, withPageNumber } from "@/lib/quickx/metadata"
import { parseTopicPath } from "@/lib/quickx/paging"
import { loadStoryPage } from "@/lib/quickx/stories"
import { inTopic, loadTopic, MIN_SUBTOPIC_STORIES, topicTrail } from "@/lib/quickx/topics"

export const revalidate = 86400

export function generateStaticParams(): { path: string[] }[] {
  return []
}

interface TopicProps {
  params: Promise<{ path: string[] }>
}

async function readAddress({ params }: TopicProps) {
  const { path } = await params
  const parsed = parseTopicPath(path)
  const topic = parsed && (await loadTopic(parsed.slugs[parsed.slugs.length - 1]))
  return topic && { topic, page: parsed.page, address: topicUrl(topic, parsed.page), requested: path.join("/") }
}

export async function generateMetadata(props: TopicProps): Promise<Metadata> {
  const found = await readAddress(props)
  if (!found) return {}
  const { topic, page, address } = found
  return pageMetadata({
    title: withPageNumber(topic.name, page),
    description: topic.description ?? `${topic.name}: articles and guides from ${QUICKX.name}.`,
    path: address,
    isHidden: topic.parent !== null && topic._count.posts < MIN_SUBTOPIC_STORIES,
  })
}

export default async function TopicPage(props: TopicProps) {
  const found = await readAddress(props)
  if (!found) notFound()
  const { topic, page, address, requested } = found
  if (!address.endsWith(`/topic/${requested}`)) permanentRedirect(address)
  const { stories, pages } = await loadStoryPage(page, { category: inTopic(topic.id) })
  if (page > pages || stories.length === 0) notFound()
  return (
    <div className="qx-container qx-main">
      <PageHead title={topic.name} text={topic.description} trail={topicTrail(topic)} />
      <SubtopicLinks subtopics={topic.subtopics} />
      <StoryList stories={stories} showTopic={topic.subtopics.length > 0} />
      <Pager page={page} pages={pages} urlOf={(target) => topicUrl(topic, target)} />
    </div>
  )
}
