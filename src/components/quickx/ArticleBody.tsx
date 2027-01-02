import { AdSlot } from "@/components/ads/AdSlot"
import { splitArticleForAd } from "@/lib/ads/inline"

const TEXT_STYLE = "qx-prose rich-content"

/** The article's text, with one ad between two of its sections when it is long enough. */
export function ArticleBody({ html }: { html: string }) {
  const [start, rest] = splitArticleForAd(html)
  return (
    <div data-article-body>
      <div className={TEXT_STYLE} dangerouslySetInnerHTML={{ __html: start }} />
      {rest && (
        <>
          <AdSlot position="content" className="my-10" />
          <div className={TEXT_STYLE} dangerouslySetInnerHTML={{ __html: rest }} />
        </>
      )}
    </div>
  )
}
