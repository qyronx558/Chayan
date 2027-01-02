import { parseNewsSources } from "@/lib/news/sources"
import { articleUrl, blogUrl, QUICKX } from "@/lib/quickx/brand"
import type { Article } from "@/lib/quickx/stories"
import { absoluteUrl } from "@/lib/utils"

export const NEWS_SOURCES_ID = "sources"

function reportAddress({ title, slug }: Article): string {
  const subject = encodeURIComponent(`Mistake in: ${title}`)
  const body = encodeURIComponent(`${absoluteUrl(articleUrl(slug))}\n\nWhat is wrong:\n`)
  return `mailto:${QUICKX.email}?subject=${subject}&body=${body}`
}

export function NewsSources({ article }: { article: Article }) {
  if (!article.news) return null
  return (
    <section aria-labelledby={NEWS_SOURCES_ID} className="qx-prose qx-measure">
      <h2 id={NEWS_SOURCES_ID}>Sources</h2>
      <ul>
        {parseNewsSources(article.news.sources).map(({ name, url, isOfficial }) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noopener">
              {name}
            </a>
            {isOfficial && " (official)"}
          </li>
        ))}
      </ul>
      <p>
        AI tools wrote this story from these reports and compared its facts with them. No editor read it before it went live. <a href={blogUrl("/about#news")}>How we make news</a>
      </p>
      <p>
        <a href={reportAddress(article)}>Report a mistake</a>
      </p>
    </section>
  )
}
