import Link from "next/link"
import { cleanTitle } from "@/lib/card-helpers"
import { articleUrl } from "@/lib/quickx/brand"
import type { Article } from "@/lib/quickx/stories"
import { loadMentions } from "@/lib/quickx/terms"

/** Articles that link to this one. */
export async function Mentions({ article }: { article: Article }) {
  const stories = await loadMentions(article)
  if (stories.length === 0) return null
  return (
    <section className="qx-mentions print:hidden">
      <h2>Mentioned in</h2>
      <ul>
        {stories.map(({ id, slug, title }) => (
          <li key={id}>
            <Link prefetch={false} href={articleUrl(slug)}>
              {cleanTitle(title)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
