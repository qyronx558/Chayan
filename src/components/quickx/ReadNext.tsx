import { loadReadNext, type Article } from "@/lib/quickx/stories"
import { StoryItem } from "./StoryItem"

/** Newest stories of the same topic. */
export async function ReadNext({ article }: { article: Article }) {
  const stories = await loadReadNext(article)
  if (stories.length === 0) return null
  return (
    <section className="qx-section qx-opens print:hidden">
      <div className="qx-section-head">
        <h2>Read next</h2>
      </div>
      <ul className="qx-thirds">
        {stories.map((story) => (
          <li key={story.id}>
            <StoryItem story={story} layout="card" showTopic={false} />
          </li>
        ))}
      </ul>
    </section>
  )
}
