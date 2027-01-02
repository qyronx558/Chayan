import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHead } from "@/components/quickx/PageHead"
import { Pager } from "@/components/quickx/Pager"
import { StoryList } from "@/components/quickx/StoryList"
import { latestUrl } from "@/lib/quickx/brand"
import { pageMetadata, withPageNumber } from "@/lib/quickx/metadata"
import { parsePageSegments } from "@/lib/quickx/paging"
import { loadStoryPage } from "@/lib/quickx/stories"

export const revalidate = 86400

export function generateStaticParams(): { page: string[] }[] {
  return []
}

interface LatestProps {
  params: Promise<{ page?: string[] }>
}

const TITLE = "Latest stories"
const TEXT = "Every story, newest first."

export async function generateMetadata({ params }: LatestProps): Promise<Metadata> {
  const page = parsePageSegments((await params).page)
  if (!page) return {}
  return pageMetadata({ title: withPageNumber(TITLE, page), description: TEXT, path: latestUrl(page) })
}

export default async function LatestPage({ params }: LatestProps) {
  const page = parsePageSegments((await params).page)
  if (!page) notFound()
  const { stories, pages } = await loadStoryPage(page)
  if (page > pages) notFound()
  return (
    <div className="qx-container qx-main">
      <PageHead title={TITLE} text={TEXT} trail={[{ label: TITLE, href: latestUrl() }]} />
      <StoryList stories={stories} />
      <Pager page={page} pages={pages} urlOf={latestUrl} />
    </div>
  )
}
