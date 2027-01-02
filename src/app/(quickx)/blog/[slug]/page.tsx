import type { Metadata } from "next"
import { EntityViewTracker } from "@/components/analytics/EntityViewTracker"
import { AdSlot } from "@/components/ads/AdSlot"
import { DiscussionSection } from "@/components/discussion/DiscussionSection"
import { ArticleBody } from "@/components/quickx/ArticleBody"
import { ArticleHead } from "@/components/quickx/ArticleHead"
import { Contents } from "@/components/quickx/Contents"
import { Mentions } from "@/components/quickx/Mentions"
import { NewsSources } from "@/components/quickx/NewsSources"
import { ReadingProgress } from "@/components/quickx/ReadingProgress"
import { ReadNext } from "@/components/quickx/ReadNext"
import { RelatedJobs } from "@/components/quickx/RelatedJobs"
import { TagLinks } from "@/components/quickx/TagLinks"
import { SeoFaq, SeoSummary } from "@/components/seo/SeoExtras"
import { extractFaq, extractSections } from "@/lib/blog-prose"
import { articleJsonLd, faqJsonLd } from "@/lib/quickx/article-json-ld"
import { articleUrl, QUICKX } from "@/lib/quickx/brand"
import { shareImages } from "@/lib/quickx/metadata"
import { loadArticle, splitTags } from "@/lib/quickx/stories"
import { linkArticleTerms } from "@/lib/quickx/terms"
import { prepareArticleHtml } from "@/lib/rich-html"
import { missingPage, withSeoOverrides } from "@/lib/seo/public"
import { absoluteUrl, safeJsonLd } from "@/lib/utils"

export const revalidate = 86400

/** Articles are built on their first visit. A build must not read and render every live article. */
export function generateStaticParams(): { slug: string }[] {
  return []
}

interface ArticleProps {
  params: Promise<{ slug: string }>
}

const MIN_SECTIONS_FOR_CONTENTS = 3

export async function generateMetadata({ params }: ArticleProps): Promise<Metadata> {
  const article = await loadArticle((await params).slug)
  if (!article) return {}
  const { id, title, createdAt, updatedAt, category } = article
  const url = absoluteUrl(articleUrl(article.slug))
  const description = article.excerpt || title
  const tags = splitTags(article.tags)
  const images = shareImages(title, article.slug)
  const metadata: Metadata = {
    title,
    description,
    keywords: tags,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: QUICKX.name,
      locale: "en_IN",
      url,
      title,
      description,
      images,
      publishedTime: createdAt.toISOString(),
      modifiedTime: updatedAt.toISOString(),
      section: category?.name,
      tags,
    },
    twitter: { card: "summary_large_image", title, description, images },
  }
  return withSeoOverrides(metadata, "BLOG", id)
}

export default async function ArticlePage({ params }: ArticleProps) {
  const { slug } = await params
  const article = await loadArticle(slug)
  if (!article) return missingPage(articleUrl(slug))

  const html = await linkArticleTerms(prepareArticleHtml(article.content), slug)
  const sections = extractSections(html)
  const faq = extractFaq(article.content)
  const tags = splitTags(article.tags)
  const hasContents = sections.length >= MIN_SECTIONS_FOR_CONTENTS

  return (
    <div className="qx-container qx-main">
      <ReadingProgress />
      <EntityViewTracker entityType="BLOG" entityId={article.id} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(articleJsonLd(article)) }} />
      {faq.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd(faq)) }} />}

      <div className="qx-article">
        <article id="blog-print-area" className="qx-article-main min-w-0">
          <ArticleHead article={article} />
          <SeoSummary entityType="BLOG" entityId={article.id} className="mb-6" />
          {hasContents && (
            <div className="lg:hidden">
              <Contents headings={sections} folded />
            </div>
          )}
          <ArticleBody html={html} />
          <NewsSources article={article} />
          <TagLinks tags={tags} />
          <Mentions article={article} />
          <SeoFaq entityType="BLOG" entityId={article.id} jsonLd={faq.length === 0} className="mt-10 print:hidden" />
        </article>
        <aside aria-label="About this article" className="hidden lg:block print:hidden">
          <div className="qx-article-aside">
            {hasContents && <Contents headings={sections} />}
          </div>
        </aside>
      </div>

      <AdSlot position="end" className="mt-10" />
      <ReadNext article={article} />
      <RelatedJobs tags={tags} />
      <div className="qx-section qx-measure mx-auto">
        <DiscussionSection postType="BLOG" postId={article.id} path={articleUrl(article.slug)} />
      </div>
    </div>
  )
}
