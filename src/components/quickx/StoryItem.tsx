import Image from "next/image"
import Link from "next/link"
import { cleanTitle } from "@/lib/card-helpers"
import { articleUrl } from "@/lib/quickx/brand"
import type { Story } from "@/lib/quickx/stories"
import { formatDate } from "@/lib/utils"

/**
 * "lead" opens the front page, "card" has its picture on top, "row" has it at
 * the side, and "brief" and "line" have no picture, and "line" is only the headline.
 */
export type StoryLayout = "lead" | "card" | "row" | "brief" | "line"
type PictureLayout = Exclude<StoryLayout, "brief" | "line">

const PICTURE_SIZES: Record<PictureLayout, string> = {
  lead: "(max-width: 1023px) 100vw, 720px",
  card: "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 400px",
  row: "(max-width: 639px) 120px, 220px",
}

interface StoryItemProps {
  story: Story
  layout: StoryLayout
  /** Left out where the page is already about one topic. */
  showTopic?: boolean
  headingLevel?: "h2" | "h3"
}

function StoryPicture({ story, layout }: { story: Story; layout: PictureLayout }) {
  return (
    <span className="qx-picture" aria-hidden>
      {story.image ? <Image src={story.image} alt="" fill sizes={PICTURE_SIZES[layout]} priority={layout === "lead"} /> : <span className="qx-picture-blank">X</span>}
    </span>
  )
}

/** One story. The whole item is the link, so the headline is its name. */
export function StoryItem({ story, layout, showTopic = true, headingLevel: Heading = "h3" }: StoryItemProps) {
  return (
    <article className={`qx-story qx-story-${layout}`}>
      {layout !== "line" && layout !== "brief" && <StoryPicture story={story} layout={layout} />}
      <div className="qx-story-text">
        {showTopic && story.category && <p className="qx-topic-name">{story.category.name}</p>}
        <Heading>
          <Link prefetch={false} href={articleUrl(story.slug)}>
            {cleanTitle(story.title)}
          </Link>
        </Heading>
        {layout !== "line" && story.excerpt && <p className="qx-standfirst">{story.excerpt}</p>}
        <time dateTime={story.createdAt.toISOString()}>{formatDate(story.createdAt, "d MMM yyyy")}</time>
      </div>
    </article>
  )
}
