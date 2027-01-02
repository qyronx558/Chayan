import type { FaqItem } from "@/lib/blog-prose"
import { stripHtmlToText } from "@/lib/blog-prose"
import { siteConfig } from "@/lib/constants"
import { absoluteUrl } from "@/lib/utils"
import { articleUrl, QUICKX, shareImageUrl } from "./brand"
import { parseNewsSources } from "@/lib/news/sources"
import { bylineOf } from "./byline"
import type { Article } from "./stories"

const PUBLISHER = {
  "@type": "Organization",
  name: QUICKX.name,
  logo: { "@type": "ImageObject", url: absoluteUrl("/quickx-icon.svg") },
  parentOrganization: { "@type": "Organization", name: siteConfig.name, url: absoluteUrl("/") },
}

export function articleJsonLd(article: Article) {
  const url = absoluteUrl(articleUrl(article.slug))
  const author = bylineOf(article.author)
  const shareImage = absoluteUrl(shareImageUrl(article.slug))
  return {
    "@context": "https://schema.org",
    "@type": article.news ? "NewsArticle" : "Article",
    headline: article.title,
    description: article.excerpt ?? undefined,
    keywords: article.tags || undefined,
    articleSection: article.category?.name,
    wordCount: stripHtmlToText(article.content).split(/\s+/).filter(Boolean).length,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    image: article.image ? [article.image, shareImage] : [shareImage],
    author: { "@type": author.type, name: author.name },
    datePublished: article.createdAt,
    dateModified: article.news?.updatedAt ?? article.updatedAt,
    citation: article.news ? parseNewsSources(article.news.sources).map(({ url: source }) => source) : undefined,
    publisher: PUBLISHER,
  }
}

export function faqJsonLd(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  }
}
