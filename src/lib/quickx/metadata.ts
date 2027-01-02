import type { Metadata } from "next"
import { absoluteUrl } from "@/lib/utils"
import { QUICKX, shareImageUrl } from "./brand"

interface PageInfo {
  title: string
  description: string
  path: string
  /** Kept out of search engines, for example a list with very few stories. */
  isHidden?: boolean
}

/** The size is repeated here so that pages do not load the image renderer. */
export function shareImages(alt: string, slug?: string) {
  return [{ url: absoluteUrl(shareImageUrl(slug)), width: 1200, height: 630, alt }]
}

export function pageMetadata({ title, description, path, isHidden = false }: PageInfo): Metadata {
  const fullTitle = `${title} | ${QUICKX.name}`
  const images = shareImages(`${QUICKX.name}: ${QUICKX.tagline}`)
  return {
    title,
    description,
    alternates: { canonical: absoluteUrl(path) },
    openGraph: { type: "website", siteName: QUICKX.name, locale: "en_IN", url: absoluteUrl(path), title: fullTitle, description, images },
    twitter: { card: "summary_large_image", title: fullTitle, description, images },
    ...(isHidden ? { robots: { index: false, follow: true } } : {}),
  }
}

export function withPageNumber(title: string, page: number): string {
  return page > 1 ? `${title}, page ${page}` : title
}
