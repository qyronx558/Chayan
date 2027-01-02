"use client"

import { BlogCard, BlogCardSkeleton, type BlogCardPost } from "@/components/blog/BlogCard"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"
import { filterValidItems } from "@/lib/card-helpers"
import { SectionHeader, useFeed } from "./shared"

interface Post extends BlogCardPost {
  id: string
}

const toPost = (raw: Record<string, unknown>): Post => ({
  id: raw.id as string,
  title: raw.title as string,
  slug: raw.slug as string,
  excerpt: (raw.excerpt as string | null) ?? null,
  image: (raw.image as string | null) ?? null,
  createdAt: raw.createdAt as string,
  category: (raw.category as BlogCardPost["category"]) ?? null,
})

/** Three latest guides. Hidden when there are none. */
export function Blog() {
  const posts = useFeed("/api/blog?limit=3", toPost)
  const list = posts ? filterValidItems(posts).slice(0, 3) : null
  if (list && list.length === 0) return null

  return (
    <section className="cj-section pt-0 sm:pt-0">
      <div className="cj-container">
        <SectionHeader title={`Guides from ${QUICKX.name}`} subtitle="Help with forms, preparation and exam days." href={blogUrl()} linkLabel="All articles" />
        <ul className="grid gap-5 md:grid-cols-3">
          {list === null
            ? Array.from({ length: 3 }).map((_, i) => (
                <li key={i}>
                  <BlogCardSkeleton />
                </li>
              ))
            : list.map((post) => (
                <li key={post.id}>
                  <BlogCard post={post} />
                </li>
              ))}
        </ul>
      </div>
    </section>
  )
}
