import Image from "next/image"
import { getReadingTimeMinutes } from "@/lib/blog-prose"
import { cleanTitle } from "@/lib/card-helpers"
import { articleUrl } from "@/lib/quickx/brand"
import { bylineOf } from "@/lib/quickx/byline"
import type { Article } from "@/lib/quickx/stories"
import { absoluteUrl, formatDate } from "@/lib/utils"
import { topicTrail } from "@/lib/quickx/topics"
import { Crumbs } from "./Crumbs"
import { NEWS_SOURCES_ID } from "./NewsSources"
import { PrintButton } from "./PrintButton"
import { SaveButton } from "./SaveButton"
import { ShareRow } from "./ShareRow"

const DATE_FORMAT = "d MMMM yyyy"

const NEWS_TIME = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })

/** News can change within a day, so its dates also show the time. */
function datesOf({ createdAt, updatedAt, news }: Article) {
  const changedAt = news?.updatedAt ?? updatedAt
  const show = (date: Date) => (news ? NEWS_TIME.format(date) : formatDate(date, DATE_FORMAT))
  const isUpdated = news ? news.updates > 0 : show(changedAt) !== show(createdAt)
  return { published: show(createdAt), updated: isUpdated ? show(changedAt) : null, changedAt }
}

function ArticleFacts({ article }: { article: Article }) {
  const { author, content, createdAt, news } = article
  const { published, updated, changedAt } = datesOf(article)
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
      {updated && (
        <div>
          <dt>Updated</dt>
          <dd>
            <time dateTime={changedAt.toISOString()}>{updated}</time>
          </dd>
        </div>
      )}
      <div>
        <dt className="sr-only">Reading time</dt>
        <dd>{getReadingTimeMinutes(content)} min read</dd>
      </div>
      {news && (
        <div>
          <dt className="sr-only">How it was made</dt>
          <dd>
            <a href={`#${NEWS_SOURCES_ID}`} className="underline underline-offset-2">Written with AI, checked against sources</a>
          </dd>
        </div>
      )}
    </dl>
  )
}

export function ArticleHead({ article }: { article: Article }) {
  const { slug, excerpt, image, category } = article
  const title = cleanTitle(article.title)
  const self = { label: title, href: articleUrl(slug) }
  const trail = [...topicTrail(category), self]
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
