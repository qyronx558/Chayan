import { notFound } from "next/navigation"
import { missingPage, withSeoOverrides } from "@/lib/seo/public"
import { AdSlot } from "@/components/ads/AdSlot"
import { GutterAd } from "@/components/ads/GutterAd"
import { SeoFaq, SeoSummary } from "@/components/seo/SeoExtras"
import Link from "next/link"
import Image from "next/image"
import type { Metadata } from "next"
import { cache } from "react"
import { prisma } from "@/lib/prisma"
import { formatCompact, formatDate, getBaseUrl, safeJsonLd } from "@/lib/utils"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { PrintButton } from "@/components/blog/PrintButton"
import { ShareRail } from "@/components/blog/ShareRail"
import { EntityViewTracker } from "@/components/analytics/EntityViewTracker"
import { ReadingProgress } from "@/components/blog/ReadingProgress"
import { TableOfContents } from "@/components/blog/TableOfContents"
import { BLOG_PROSE_CLASSES, getReadingTimeMinutes, extractTakeaways, extractFaq } from "@/lib/blog-prose"
import { prepareArticleHtml } from "@/lib/rich-html"
import { splitArticleForAd } from "@/lib/ads/inline"
import { AuthorCard } from "@/components/blog/AuthorCard"
import { BlogCard } from "@/components/blog/BlogCard"
import { KeyTakeaways } from "@/components/blog/KeyTakeaways"
import { FaqBlock } from "@/components/blog/FaqBlock"
import { SaveButton } from "@/components/blog/SaveButton"
import { RelatedJobs } from "@/components/blog/RelatedJobs"
import { DiscussionSection } from "@/components/discussion/DiscussionSection"
import { RelatedContent } from "@/components/shared/RelatedContent"
import { SectionHeader } from "@/components/home/landing/shared"
import "@/app/landing.css"

export const revalidate = 86400

// Generate articles on their first request, then use the one-hour ISR cache.
// Builds must not enumerate and render live database records.
export function generateStaticParams(): { slug: string }[] {
  return []
}

const getPublishedPost = cache((slug: string) =>
  prisma.blogPost.findUnique({
    where: { slug, published: true },
    include: { category: true },
  })
)

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = await getPublishedPost(slug)
  if (!post) return { title: "Post Not Found" }

  const baseUrl = getBaseUrl()
  const keywords = post.tags ? post.tags.split(",").map((t) => t.trim()).filter(Boolean) : undefined
  const ogImage = `${baseUrl}/blog/${post.slug}/opengraph-image`
  return withSeoOverrides({
    title: post.title,
    description: post.excerpt || post.title,
    keywords,
    alternates: { canonical: `${baseUrl}/blog/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.excerpt || post.title,
      type: "article",
      publishedTime: post.createdAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      section: post.category?.name,
      tags: keywords,
      images: [{ url: ogImage, width: 1200, height: 630, alt: post.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${post.title} | ChayanJobs Blog`,
      description: post.excerpt || post.title,
      images: [ogImage],
    },
  }, "BLOG", post.id)
}

export default async function BlogDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = await getPublishedPost(slug)
  if (!post) await missingPage(`/blog/${slug}`)
  if (!post || !post.published) notFound()

  const [relatedPosts, prevPost, nextPost] = await Promise.all([
    prisma.blogPost.findMany({
      where: post.categoryId
        ? { id: { not: post.id }, published: true, moderation: "APPROVED", categoryId: post.categoryId }
        : { id: { not: post.id }, published: true, moderation: "APPROVED" },
      take: 3,
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, slug: true, excerpt: true, image: true, views: true, createdAt: true, content: true },
    }),
    prisma.blogPost.findFirst({
      where: { published: true, moderation: "APPROVED", createdAt: { lt: post.createdAt } },
      orderBy: { createdAt: "desc" },
      select: { title: true, slug: true },
    }),
    prisma.blogPost.findFirst({
      where: { published: true, moderation: "APPROVED", createdAt: { gt: post.createdAt } },
      orderBy: { createdAt: "asc" },
      select: { title: true, slug: true },
    }),
  ])

  const baseUrl = getBaseUrl()
  const breadCrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${baseUrl}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: `${baseUrl}/blog/${post.slug}` },
    ],
  }

  const tags = post.tags ? post.tags.split(",").map((t) => t.trim()).filter(Boolean) : []
  const readingTime = getReadingTimeMinutes(post.content)
  const articleHtml = prepareArticleHtml(post.content)
  const [articleStart, articleRest] = splitArticleForAd(articleHtml)
  const takeaways = extractTakeaways(post.excerpt, post.content, 3)
  const faqs = extractFaq(post.content, 4)
  const authorName = post.author || "ChayanJobs Team"
  const wordCount = post.content ? post.content.replace(/<[^>]+>/g, " ").trim().split(/\s+/).length : 0
  const postUrl = `${baseUrl}/blog/${post.slug}`

  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt,
    keywords: post.tags || undefined,
    articleSection: post.category?.name,
    wordCount,
    timeRequired: `PT${readingTime}M`,
    mainEntityOfPage: { "@type": "WebPage", "@id": postUrl },
    image: post.image ? [post.image, `${postUrl}/opengraph-image`] : [`${postUrl}/opengraph-image`],
    author: { "@type": "Person", name: authorName },
    datePublished: post.createdAt,
    dateModified: post.updatedAt,
    publisher: { "@type": "Organization", name: "ChayanJobs", logo: { "@type": "ImageObject", url: `${baseUrl}/icon.svg` } },
  }

  const faqLd = faqs.length > 0 ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  } : null

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container !max-w-6xl pb-16 pt-5 sm:pt-8">
        <ReadingProgress />
        <EntityViewTracker entityType="BLOG" entityId={post.id} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadCrumbLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(articleLd) }} />
        {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqLd) }} />}

        <div className="print:hidden">
          <BreadcrumbNav
            segments={[
              { label: "Blog", href: "/blog" },
              ...(post.category ? [{ label: post.category.name, href: `/blog/topic/${post.category.slug}` }] : []),
              { label: post.title.length > 60 ? `${post.title.slice(0, 60)}…` : post.title, href: `/blog/${post.slug}` },
            ]}
            className="mb-5"
          />
        </div>
        <SeoSummary entityType="BLOG" entityId={post.id} className="mb-5 print:hidden" />

        <div className="relative grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] print:block">
          <GutterAd />
          <div className="cj-card min-w-0">
            <header id="blog-print-header" className="p-5 pb-0 sm:p-9 sm:pb-0">
              {post.category && (
                <Link prefetch={false} href={`/blog/topic/${post.category.slug}`} data-tint={post.category.color ?? undefined} className="cj-chip">
                  <span className="cj-dot" aria-hidden />
                  {post.category.name}
                </Link>
              )}
              <h1 className="cj-title mt-4 break-words text-foreground sm:!text-[2.5rem] sm:!leading-[1.15]">{post.title}</h1>
              {post.excerpt && <p className="cj-lead mt-3 text-muted-foreground">{post.excerpt}</p>}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b border-[var(--cj-border)] pb-5">
                <div className="text-sm text-muted-foreground">
                  <p className="font-semibold text-foreground">{authorName}</p>
                  <p className="mt-0.5">{[formatDate(post.createdAt), `${readingTime} min read`, `${formatCompact(post.views)} views`].join(" · ")}</p>
                </div>
                <div className="flex items-center gap-2 print:hidden">
                  <SaveButton slug={post.slug} title={post.title} />
                  <PrintButton title={post.title} />
                </div>
              </div>
            </header>

            <article id="blog-print-area" className="p-5 pt-6 sm:p-9 sm:pt-7">
              {/* Print-only masthead: brand + canonical + print date */}
              <div className="hidden print:mb-6 print:block print:border-b-2 print:border-black print:pb-4">
                <p className="print:text-lg print:font-extrabold print:text-black">ChayanJobs Blog</p>
                <p className="print:text-xs print:text-muted-foreground">{postUrl} | Printed {formatDate(new Date())} | {formatCompact(post.views)} views | {readingTime} min read</p>
              </div>

              {post.image && (
                <div className="relative mb-8 aspect-[16/9] w-full overflow-hidden rounded-[14px] bg-[var(--cj-surface-2)]">
                  <Image src={post.image} alt={post.title} fill priority sizes="(max-width: 1024px) 100vw, 760px" className="object-cover" />
                </div>
              )}

              <KeyTakeaways items={takeaways} />

              <div className="mb-8 lg:hidden print:hidden">
                <TableOfContents />
              </div>

              {articleHtml && (
                <div data-article-body className="cj-article break-words">
                  <div className={BLOG_PROSE_CLASSES} dangerouslySetInnerHTML={{ __html: articleStart }} />
                  {articleRest && (
                    <>
                      <AdSlot position="content" className="my-8" />
                      <div className={BLOG_PROSE_CLASSES} dangerouslySetInnerHTML={{ __html: articleRest }} />
                    </>
                  )}
                </div>
              )}

              <FaqBlock items={faqs} />

              {tags.length > 0 && (
                <div role="group" aria-label="Tags" className="mt-8 flex flex-wrap gap-2 print:hidden">
                  {tags.map((tag) => (
                    <Link prefetch={false} key={tag} href={`/blog/tag/${tag.toLowerCase().replace(/\s+/g, "-")}`} className="cj-chip">
                      {tag}
                    </Link>
                  ))}
                </div>
              )}

              <AuthorCard name={authorName} />
              <p className="cj-small mt-4 text-muted-foreground">Last updated {formatDate(post.updatedAt)}</p>

              <div className="mt-6 border-t border-[var(--cj-border)] pt-5 lg:hidden print:hidden">
                <p className="font-semibold text-foreground">Share this article</p>
                <div className="-ml-2.5 mt-1">
                  <ShareRail title={post.title} url={postUrl} />
                </div>
              </div>
            </article>
          </div>

          <aside aria-label="About this article" className="hidden space-y-5 lg:sticky lg:top-20 lg:block print:hidden">
            <TableOfContents />
            <div className="cj-card p-5">
              <p className="font-semibold text-foreground">Share this article</p>
              <div className="-ml-2.5 mt-2">
                <ShareRail title={post.title} url={postUrl} />
              </div>
            </div>
            <AdSlot position="side" />
          </aside>
        </div>

        {(prevPost || nextPost) && (
          <nav className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-5 print:hidden" aria-label="More articles">
            {prevPost && (
              <Link prefetch={false} href={`/blog/${prevPost.slug}`} className="cj-card cj-card-link p-5">
                <span className="cj-small flex items-center gap-1 text-muted-foreground">
                  <ChevronLeft className="h-4 w-4" aria-hidden /> Previous
                </span>
                <span className="cj-h3 mt-1 line-clamp-2 text-foreground">{prevPost.title}</span>
              </Link>
            )}
            {nextPost && (
              <Link prefetch={false} href={`/blog/${nextPost.slug}`} className="cj-card cj-card-link p-5 text-right sm:col-start-2">
                <span className="cj-small flex items-center justify-end gap-1 text-muted-foreground">
                  Next <ChevronRight className="h-4 w-4" aria-hidden />
                </span>
                <span className="cj-h3 mt-1 line-clamp-2 text-foreground">{nextPost.title}</span>
              </Link>
            )}
          </nav>
        )}

        <SeoFaq entityType="BLOG" entityId={post.id} jsonLd={!faqLd} className="mt-10 print:hidden" />

        <AdSlot position="end" className="mt-10" />

        {relatedPosts.length > 0 && (
          <section className="mt-12 print:hidden">
            <SectionHeader title="Related articles" href="/blog" linkLabel="All articles" className="mb-4" />
            <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {relatedPosts.map((rp) => (
                <li key={rp.id} className="min-w-0">
                  <BlogCard post={{ ...rp, category: post.category, readingTime: getReadingTimeMinutes(rp.content) }} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <RelatedJobs tags={tags} />
        <RelatedContent kind="blog" id={post.id} shownSlugs={relatedPosts.map((shown) => shown.slug)} />

        <div className="print:hidden">
          <DiscussionSection postType="BLOG" postId={post.id} path={`/blog/${post.slug}`} />
        </div>
      </div>
    </div>
  )
}
