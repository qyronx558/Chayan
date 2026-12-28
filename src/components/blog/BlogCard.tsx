import Image from "next/image"
import Link from "next/link"
import { Bot, Briefcase, GraduationCap, Newspaper, TrendingUp, Wallet, Zap, type LucideIcon } from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"

export interface BlogCardPost {
  title: string
  slug: string
  excerpt: string | null
  image: string | null
  createdAt: string | Date
  /** Minutes. Left out where the article text is not loaded. */
  readingTime?: number
  /** `color` is a `data-tint` name and `icon` a lucide icon name, both set in admin. */
  category: { name: string; color?: string | null; icon?: string | null } | null
}

const CATEGORY_ICONS: Record<string, LucideIcon> = { Bot, Briefcase, GraduationCap, TrendingUp, Wallet, Zap }

/** The article's picture, or its topic's colour and icon when it has none. */
function Cover({ post, sizes, priority, className }: { post: BlogCardPost; sizes: string; priority?: boolean; className?: string }) {
  const Icon = CATEGORY_ICONS[post.category?.icon ?? ""] ?? Newspaper
  return (
    <span data-tint={post.category?.color ?? "blue"} className={cn("cj-tint relative flex items-center justify-center overflow-hidden", className)}>
      {post.image ? <Image src={post.image} alt="" fill sizes={sizes} priority={priority} className="object-cover" /> : <Icon className="h-10 w-10" strokeWidth={1.5} aria-hidden />}
    </span>
  )
}

/**
 * One article. "card" stacks the cover on top, "row" puts a small cover beside
 * the text, "lead" is the large one at the top of the guides page.
 */
export function BlogCard({ post, variant = "card" }: { post: BlogCardPost; variant?: "card" | "row" | "lead" }) {
  const meta = [formatDate(post.createdAt, "d MMM yyyy"), post.readingTime && `${post.readingTime} min read`].filter(Boolean).join(" · ")

  if (variant === "row") {
    return (
      <Link prefetch={false} href={`/blog/${post.slug}`} className="cj-card cj-card-link flex gap-4 overflow-hidden p-4 sm:gap-5">
        <Cover post={post} sizes="180px" className="h-20 w-24 shrink-0 rounded-[12px] sm:h-28 sm:w-44" />
        <span className="flex min-w-0 flex-1 flex-col">
          {post.category && <span className="cj-small text-muted-foreground">{post.category.name}</span>}
          <span className="cj-h3 mt-0.5 line-clamp-2 text-foreground">{cleanTitle(post.title)}</span>
          {post.excerpt && <span className="mt-1 text-sm text-muted-foreground max-sm:hidden sm:line-clamp-2">{post.excerpt}</span>}
          <span className="cj-small mt-auto pt-2 text-muted-foreground">{meta}</span>
        </span>
      </Link>
    )
  }

  const lead = variant === "lead"
  return (
    <Link prefetch={false} href={`/blog/${post.slug}`} className="cj-card cj-card-link flex h-full flex-col overflow-hidden">
      <Cover
        post={post}
        priority={lead}
        sizes={lead ? "(max-width: 1024px) 100vw, 60vw" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"}
        className={lead ? "aspect-[16/9] w-full lg:aspect-auto lg:min-h-64 lg:flex-1" : "aspect-[16/9] w-full"}
      />
      <span className={cn("flex flex-col p-5", lead ? "sm:p-7" : "flex-1")}>
        {post.category && <span className="cj-small text-muted-foreground">{post.category.name}</span>}
        <span className={cn("mt-1 text-foreground", lead ? "cj-h2" : "cj-h3 line-clamp-2")}>{cleanTitle(post.title)}</span>
        {post.excerpt && <span className={cn("mt-2 line-clamp-2 text-muted-foreground", !lead && "text-sm")}>{post.excerpt}</span>}
        <span className="cj-small mt-auto pt-4 text-muted-foreground">{meta}</span>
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
