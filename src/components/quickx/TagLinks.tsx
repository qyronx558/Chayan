import Link from "next/link"
import { tagUrl } from "@/lib/quickx/brand"

export function TagLinks({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null
  return (
    <ul aria-label="Tags" className="qx-tags">
      {tags.map((tag) => (
        <li key={tag}>
          <Link prefetch={false} href={tagUrl(tag)}>
            {tag}
          </Link>
        </li>
      ))}
    </ul>
  )
}
