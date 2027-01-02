import Link from "next/link"
import { topicUrl } from "@/lib/quickx/brand"
import type { Topic } from "@/lib/quickx/topics"

export function SubtopicLinks({ subtopics }: { subtopics: Topic[] }) {
  if (subtopics.length === 0) return null
  return (
    <ul aria-label="Subtopics" className="qx-subtopics">
      {subtopics.map((subtopic) => (
        <li key={subtopic.id}>
          <Link prefetch={false} href={topicUrl(subtopic)}>
            {subtopic.name}
          </Link>
        </li>
      ))}
    </ul>
  )
}
