import { publicApiResponse } from "@/lib/cache"
import { sitePages } from "@/lib/site-pages"

/** Guides and tools for the chayanjobs-semantic index. Changes only with a release. */
export function GET() {
  return publicApiResponse({ items: sitePages() }, "static")
}
