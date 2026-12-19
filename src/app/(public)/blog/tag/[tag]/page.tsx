import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { getBaseUrl, safeJsonLd } from "@/lib/utils"
import { getReadingTimeMinutes } from "@/lib/blog-prose"
import { InlineAds } from "@/components/ads/InlineAds"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { BlogCard } from "@/components/blog/BlogCard"
import "@/app/landing.css"

export const revalidate = 86400

export function generateStaticParams(): Record<string, string>[] {
  return []
}

interface PageProps {
  params: Promise<{ tag: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tag } = await params
  const baseUrl = getBaseUrl()
  const label = tag.replace(/-/g, " ")
  return {
    title: `${label.charAt(0).toUpperCase() + label.slice(1)} Articles | ChayanJobs Blog`,
    description: `Articles tagged "${label}" on ChayanJobs Blog.`,
    alternates: { canonical: `${baseUrl}/blog/tag/${tag}` },
  }
}

export default async function BlogTagPage({ params }: PageProps) {
  const { tag } = await params

  const posts = await prisma.blogPost.findMany({
    where: { published: true, tags: { contains: tag } },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { category: true },
  })

  if (posts.length === 0) notFound()

  const label = tag.replace(/-/g, " ")

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: label,
    url: `${getBaseUrl()}/blog/tag/${tag}`,
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

        <BreadcrumbNav
          segments={[
            { label: "Blog", href: "/blog" },
            { label: `Tag: ${label}`, href: `/blog/tag/${tag}` },
          ]}
          className="mb-5"
        />
        <header>
          <h1 className="cj-title text-foreground first-letter:uppercase">{label}</h1>
          <p className="mt-1 text-muted-foreground">
            {posts.length} {posts.length === 1 ? "article" : "articles"}
          </p>
        </header>

        <ul className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          <InlineAds>
            {posts.map((p) => (
              <li key={p.id} className="min-w-0">
                <BlogCard post={{ ...p, readingTime: getReadingTimeMinutes(p.content) }} />
              </li>
            ))}
          </InlineAds>
        </ul>
      </div>
    </div>
  )
}
