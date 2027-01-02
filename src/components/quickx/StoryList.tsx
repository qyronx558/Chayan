import { InlineAds } from "@/components/ads/InlineAds"
import type { Story } from "@/lib/quickx/stories"
import { StoryItem } from "./StoryItem"

/** Stories in rows, with ads between them as set in Admin. */
export function StoryList({ stories, showTopic }: { stories: Story[]; showTopic?: boolean }) {
  return (
    <ul className="qx-list">
      <InlineAds>
        {stories.map((story) => (
          <li key={story.id}>
            <StoryItem story={story} layout="row" showTopic={showTopic} headingLevel="h2" />
          </li>
        ))}
      </InlineAds>
    </ul>
  )
}
