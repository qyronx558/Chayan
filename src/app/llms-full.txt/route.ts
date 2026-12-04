import { buildLlmsTxt } from "@/lib/seo/llms"

/** Longer llms.txt with more pages and each page's TL;DR (Admin → SEO overrides). */
export const revalidate = 21600

export async function GET() {
  return new Response(await buildLlmsTxt(true), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
  })
}
