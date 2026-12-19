import { notFound } from "next/navigation"
import Link from "next/link"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { getBaseUrl, safeJsonLd } from "@/lib/utils"
import { getReadingTimeMinutes } from "@/lib/blog-prose"
import { InlineAds } from "@/components/ads/InlineAds"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { Newspaper } from "lucide-react"
import { BlogCard } from "@/components/blog/BlogCard"
import { ListMessage } from "@/components/listing/ListMessage"
import "@/app/landing.css"

export const revalidate = 86400

export function generateStaticParams(): Record<string, string>[] {
  return []
}

interface PageProps {
  params: Promise<{ categorySlug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { categorySlug } = await params
  const category = await prisma.blogCategory.findUnique({ where: { slug: categorySlug } })
  if (!category) return { title: "Category Not Found" }

  const baseUrl = getBaseUrl()
  return {
    title: `${category.name} Articles & Guides | ChayanJobs Blog`,
    description: category.description || `${category.name} articles, guides and resources on ChayanJobs.`,
    alternates: { canonical: `${baseUrl}/blog/topic/${category.slug}` },
    openGraph: { title: `${category.name} | ChayanJobs Blog`, description: category.description || undefined },
  }
}

export default async function BlogCategoryPage({ params }: PageProps) {
  const { categorySlug } = await params
  const category = await prisma.blogCategory.findUnique({
    where: { slug: categorySlug },
    include: { posts: { where: { published: true }, orderBy: { createdAt: "desc" }, take: 24, select: { id: true, title: true, slug: true, excerpt: true, image: true, content: true, views: true, createdAt: true } } },
  })

  if (!category) notFound()

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: category.name,
    description: category.description,
    url: `${getBaseUrl()}/blog/topic/${category.slug}`,
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

        <BreadcrumbNav
          segments={[
            { label: "Blog", href: "/blog" },
            { label: category.name, href: `/blog/topic/${category.slug}` },
          ]}
          className="mb-5"
        />
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="cj-title text-foreground">{category.name}</h1>
            {category.description && <p className="mt-1 max-w-2xl text-muted-foreground">{category.description}</p>}
          </div>
          <Link href="/blog" className="cj-btn cj-btn-outline self-start !px-4 sm:self-auto">
            All topics
          </Link>
        </header>

        <div className="mt-6">
          {category.posts.length > 0 ? (
            <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              <InlineAds>
                {category.posts.map((p) => (
                  <li key={p.id} className="min-w-0">
                    <BlogCard post={{ ...p, category, readingTime: getReadingTimeMinutes(p.content) }} />
                  </li>
                ))}
              </InlineAds>
            </ul>
          ) : (
            <ListMessage icon={Newspaper} title="No articles yet" text="There is nothing in this topic right now. Please check back soon." />
          )}
        </div>
      </div>
    </div>
  )
}
