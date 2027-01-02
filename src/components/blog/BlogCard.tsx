import Image from "next/image"
import Link from "next/link"
import { Bot, Briefcase, GraduationCap, Newspaper, TrendingUp, Wallet, Zap, type LucideIcon } from "lucide-react"
import { formatDate } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"
import { articleUrl, quickxLinkProps } from "@/lib/quickx/brand"

export interface BlogCardPost {
  title: string
  slug: string
  excerpt: string | null
  image: string | null
  createdAt: string | Date
  /** `color` is a `data-tint` name and `icon` a lucide icon name, both set in admin. */
  category: { name: string; color?: string | null; icon?: string | null } | null
}

const CATEGORY_ICONS: Record<string, LucideIcon> = { Bot, Briefcase, GraduationCap, TrendingUp, Wallet, Zap }

/** The article's picture, or its topic's colour and icon when it has none. */
function Cover({ post }: { post: BlogCardPost }) {
  const Icon = CATEGORY_ICONS[post.category?.icon ?? ""] ?? Newspaper
  return (
    <span data-tint={post.category?.color ?? "blue"} className="cj-tint relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden">
      {post.image ? <Image src={post.image} alt="" fill sizes="(max-width: 767px) 100vw, 33vw" className="object-cover" /> : <Icon className="h-10 w-10" strokeWidth={1.5} aria-hidden />}
    </span>
  )
}

/** One article, as shown on the ChayanJobs home page. */
export function BlogCard({ post }: { post: BlogCardPost }) {
  const url = articleUrl(post.slug)
  return (
    <Link prefetch={false} href={url} {...quickxLinkProps(url)} className="cj-card cj-card-link flex h-full flex-col overflow-hidden">
      <Cover post={post} />
      <span className="flex flex-1 flex-col p-5">
        {post.category && <span className="cj-small text-muted-foreground">{post.category.name}</span>}
        <span className="cj-h3 mt-1 line-clamp-2 text-foreground">{cleanTitle(post.title)}</span>
        {post.excerpt && <span className="mt-2 line-clamp-2 text-sm text-muted-foreground">{post.excerpt}</span>}
        <span className="cj-small mt-auto pt-4 text-muted-foreground">{formatDate(post.createdAt, "d MMM yyyy")}</span>
      </span>
    </Link>
  )
}

export function BlogCardSkeleton() {
  return (
    <div className="cj-card overflow-hidden" aria-hidden>
      <div className="cj-skel aspect-[16/9] !rounded-none" />
      <div className="space-y-2 p-5">
        <div className="cj-skel h-3 w-1/3" />
        <div className="cj-skel h-4 w-11/12" />
        <div className="cj-skel h-4 w-2/3" />
      </div>
    </div>
  )
}
