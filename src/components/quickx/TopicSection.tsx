import Link from "next/link"
import { topicUrl } from "@/lib/quickx/brand"
import type { Story } from "@/lib/quickx/stories"
import type { MenuTopic } from "@/lib/quickx/topics"
import { StoryItem } from "./StoryItem"
import { SubtopicLinks } from "./SubtopicLinks"

interface TopicSectionProps {
  topic: MenuTopic
  stories: Story[]
  /** One large story beside a list of headlines. Otherwise all stories are the same size. */
  hasFeature: boolean
}

function FeatureLayout({ stories: [first, ...rest] }: { stories: Story[] }) {
  return (
    <div className="qx-section-body qx-section-feature">
      <StoryItem story={first} layout="card" showTopic={false} />
      <ul className="qx-lines">
        {rest.map((story) => (
          <li key={story.id}>
            <StoryItem story={story} layout="brief" showTopic={false} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function PairsLayout({ stories }: { stories: Story[] }) {
  return (
    <ul className="qx-section-body qx-section-pairs">
      {stories.map((story) => (
        <li key={story.id}>
          <StoryItem story={story} layout="row" showTopic={false} />
        </li>
      ))}
    </ul>
  )
}

export function TopicSection({ topic, stories, hasFeature }: TopicSectionProps) {
  const Layout = hasFeature ? FeatureLayout : PairsLayout
  return (
    <section className="qx-section qx-opens">
      <div className="qx-section-head">
        <h2>{topic.name}</h2>
        <Link prefetch={false} href={topicUrl(topic)}>
          All {topic.name}
        </Link>
      </div>
      <SubtopicLinks subtopics={topic.subtopics} />
      <Layout stories={stories} />
    </section>
  )
}
