import { buildLlmsTxt } from "@/lib/seo/llms"

/** https://llmstxt.org - a markdown map of the site for AI assistants (Admin → SEO → AI search). */
export const revalidate = 21600

export async function GET() {
  return new Response(await buildLlmsTxt(false), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
  })
}
