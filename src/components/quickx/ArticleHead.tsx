import Image from "next/image"
import { getReadingTimeMinutes } from "@/lib/blog-prose"
import { cleanTitle } from "@/lib/card-helpers"
import { articleUrl, topicUrl } from "@/lib/quickx/brand"
import { bylineOf } from "@/lib/quickx/byline"
import type { Article } from "@/lib/quickx/stories"
import { absoluteUrl, formatDate } from "@/lib/utils"
import { Crumbs } from "./Crumbs"
import { PrintButton } from "./PrintButton"
import { SaveButton } from "./SaveButton"
import { ShareRow } from "./ShareRow"

const DATE_FORMAT = "d MMMM yyyy"

function ArticleFacts({ article: { author, content, createdAt, updatedAt } }: { article: Article }) {
  const published = formatDate(createdAt, DATE_FORMAT)
  const updated = formatDate(updatedAt, DATE_FORMAT)
  return (
    <dl>
      <div>
        <dt>By</dt>
        <dd>{bylineOf(author).name}</dd>
      </div>
      <div>
        <dt>Published</dt>
        <dd>
          <time dateTime={createdAt.toISOString()}>{published}</time>
        </dd>
      </div>
      {updated !== published && (
        <div>
          <dt>Updated</dt>
          <dd>
            <time dateTime={updatedAt.toISOString()}>{updated}</time>
          </dd>
        </div>
      )}
      <div>
        <dt className="sr-only">Reading time</dt>
        <dd>{getReadingTimeMinutes(content)} min read</dd>
      </div>
    </dl>
  )
}

export function ArticleHead({ article }: { article: Article }) {
  const { slug, excerpt, image, category } = article
  const title = cleanTitle(article.title)
  const self = { label: title, href: articleUrl(slug) }
  const trail = category ? [{ label: category.name, href: topicUrl(category.slug) }, self] : [self]
  return (
    <header className="qx-article-head">
      <Crumbs trail={trail} />
      <h1>{title}</h1>
      {excerpt && <p>{excerpt}</p>}
      <div className="qx-byline">
        <ArticleFacts article={article} />
        <div className="qx-actions">
          <ShareRow title={title} url={absoluteUrl(articleUrl(slug))} />
          <SaveButton slug={slug} title={title} />
          <PrintButton title={title} />
        </div>
      </div>
      {image && (
        <div className="qx-picture mb-8">
          <Image src={image} alt="" fill priority sizes="(max-width: 720px) 100vw, 680px" />
        </div>
      )}
    </header>
  )
}
