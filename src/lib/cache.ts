import { revalidatePath, revalidateTag } from "next/cache"
import { NextResponse } from "next/server"
import { scheduleSearchIndexRefresh } from "@/lib/search-index-refresh"
import { scheduleSearchEngineNotice } from "@/lib/seo/announce"

export const CACHE_POLICY = {
  gov: { sMaxAge: 21600, swr: 86400 },
  // Private data changes with the 3-hourly feed sync, which also bumps the
  // data version that busts these URLs from regenerated pages.
  private: { sMaxAge: 10800, swr: 86400 },
  blog: { sMaxAge: 86400, swr: 86400 },
  search: { sMaxAge: 900, swr: 3600 },
  static: { sMaxAge: 86400, swr: 604800 },
} as const

export type CachePolicy = keyof typeof CACHE_POLICY

export const CACHE_TAGS = {
  taxonomy: "taxonomy",
  locations: "locations",
  govCounts: "gov-counts",
  privateFilters: "private-filters",
  ads: "ads",
} as const

export function cacheControl(policy: CachePolicy | number) {
  const { sMaxAge, swr } = typeof policy === "number" ? { sMaxAge: policy, swr: policy * 2 } : CACHE_POLICY[policy]
  return `public, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`
}

export function publicApiResponse<T>(body: T, policy: CachePolicy | number = 60) {
  return NextResponse.json(body, { headers: { "Cache-Control": cacheControl(policy) } })
}

export function noStoreResponse<T>(body: T, init?: ResponseInit) {
  const headers = new Headers(init?.headers)
  headers.set("Cache-Control", "private, no-store")
  return NextResponse.json(body, { ...init, headers })
}

export type ContentKind =
  | "job"
  | "private-job"
  | "result"
  | "admit-card"
  | "admission"
  | "answer-key"
  | "syllabus"
  | "blog"
  | "featured"
  | "exam"

export interface RevalidateScope {
  categorySlugs?: (string | null | undefined)[]
  stateSlug?: string | null
  districtSlug?: string | null
  companySlug?: string | null
}

const LIST_ROUTES: Record<ContentKind, string[]> = {
  job: ["/jobs", "/jobs/states"],
  "private-job": ["/private-jobs", "/private-jobs/remote", "/private-jobs/freshers", "/private-jobs/walkins"],
  result: ["/results"],
  "admit-card": ["/admit-cards"],
  admission: ["/admissions"],
  "answer-key": ["/answer-keys"],
  syllabus: ["/syllabus"],
  blog: ["/blog"],
  featured: [],
  exam: ["/exams"],
}

/**
 * Search engines read these to find new pages, so they change together with the content.
 * The private-job sitemaps are left to their daily timer: each rewrite stores about 9 MB.
 */
const SITEMAPS = ["/sitemap.xml", "/news-sitemap.xml"]

export const DETAIL_ROUTE: Partial<Record<ContentKind, string>> = {
  job: "/apply",
  "private-job": "/private-jobs",
  result: "/result",
  "admit-card": "/admit-card",
  admission: "/admission",
  "answer-key": "/answer-key",
  syllabus: "/syllabus",
  blog: "/blog",
  exam: "/exams",
}

/** Lists split over several addresses. The pattern refreshes all of them. */
const PAGED_LISTS: Partial<Record<ContentKind, string[]>> = {
  blog: ["/(quickx)/blog/latest/[[...page]]", "/(quickx)/blog/topic/[...path]"],
}

const DETAIL_SUBPAGES: Partial<Record<ContentKind, string[]>> = {
  job: ["/start"],
  "private-job": ["/apply"],
  result: ["/view"],
  "admit-card": ["/view"],
  admission: ["/view"],
  "answer-key": ["/view"],
  syllabus: ["/view"],
}

/** The newsroom scripts share this code but have no page cache: they ask the site to refresh instead. */
function reportFailure(action: string, error: unknown) {
  const isOutsideNext = error instanceof Error && error.message.includes("static generation store missing")
  if (!isOutsideNext) console.error(`[cache] ${action} failed:`, error)
}

function safeRevalidatePath(path: string, type?: "page") {
  try {
    if (type) revalidatePath(path, type)
    else revalidatePath(path)
  } catch (error) { reportFailure("revalidatePath", error) }
}

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag, "max")
  } catch (error) { reportFailure("revalidateTag", error) }
}

/** Every article, for a change that can show in any of them. */
export function revalidateArticlePages() {
  safeRevalidatePath("/(quickx)/blog/[slug]", "page")
}

export function revalidateTags(tags: string[]) {
  for (const tag of tags) safeRevalidateTag(tag)
}

/** Unlike revalidateTags, the next request waits for fresh data instead of getting the old copy once more. */
export function expireTag(tag: string) {
  revalidateTag(tag, { expire: 0 })
}

export function revalidateLocationPages(stateSlug?: string | null, districtSlug?: string | null) {
  safeRevalidateTag(CACHE_TAGS.locations)
  safeRevalidatePath("/jobs/states")
  if (stateSlug) safeRevalidatePath(`/jobs/state/${stateSlug}`)
  if (stateSlug && districtSlug) safeRevalidatePath(`/jobs/district/${stateSlug}/${districtSlug}`)
}

export function revalidatePublicContent(kind: ContentKind, slug?: string | null, scope: RevalidateScope = {}) {
  const paths = new Set<string>(["/", ...LIST_ROUTES[kind]])
  const detail = DETAIL_ROUTE[kind]
  if (slug && detail) {
    paths.add(`${detail}/${slug}`)
    for (const sub of DETAIL_SUBPAGES[kind] ?? []) paths.add(`${detail}/${slug}${sub}`)
  }
  for (const category of scope.categorySlugs ?? []) if (category) paths.add(`/category/${category}`)
  if (scope.stateSlug) paths.add(`/jobs/state/${scope.stateSlug}`)
  if (scope.stateSlug && scope.districtSlug) paths.add(`/jobs/district/${scope.stateSlug}/${scope.districtSlug}`)
  if (scope.companySlug) paths.add(`/companies/${scope.companySlug}`)
  if (kind !== "featured") for (const sitemap of SITEMAPS) paths.add(sitemap)
  for (const path of paths) safeRevalidatePath(path)
  for (const pattern of PAGED_LISTS[kind] ?? []) safeRevalidatePath(pattern, "page")
  if (kind === "job") safeRevalidateTag(CACHE_TAGS.govCounts)
  if (kind === "private-job") safeRevalidateTag(CACHE_TAGS.privateFilters)
  if (kind !== "featured") {
    scheduleSearchIndexRefresh()
    scheduleSearchEngineNotice()
  }
}
