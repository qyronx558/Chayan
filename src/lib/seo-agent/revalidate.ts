import { siteBase } from "@/lib/seo/indexnow"
import { SEO_CONTENT_KIND, type SeoEntityType } from "@/lib/seo/types"
import { logAndReturn } from "@/lib/log-fallback"

/**
 * Inside the site, applies revalidate pages directly. The GitHub runner is not the
 * site, so it collects what changed and asks the site once at the end of the run
 * (POST /api/cron/revalidate, Bearer CRON_SECRET), the same way the ingest bot does.
 */

const pending = new Map<string, Set<string>>()

export function noteChanged(type: SeoEntityType, slug: string) {
  const kind = SEO_CONTENT_KIND[type]
  pending.set(kind, (pending.get(kind) ?? new Set()).add(slug))
}

export async function flushRevalidations(log: (m: string) => void = () => {}): Promise<number> {
  if (!pending.size) return 0
  const jobs = [...pending.entries()]
  pending.clear()
  // Inside Next.js the apply already revalidated in-process.
  if (process.env.NEXT_RUNTIME || !process.env.CRON_SECRET) return 0
  let sent = 0
  for (const [kind, slugs] of jobs) {
    const list = [...slugs]
    for (let i = 0; i < list.length; i += 200) {
      const res = await fetch(`${siteBase()}/api/cron/revalidate`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env.CRON_SECRET}` },
        body: JSON.stringify({ kind, slugs: list.slice(i, i + 200) }),
        signal: AbortSignal.timeout(30_000),
      }).catch(logAndReturn("seo-agent/revalidate", null))
      if (res?.ok) sent += Math.min(200, list.length - i)
      else log(`revalidate ${kind}: ${res?.status ?? "no response"}`)
    }
  }
  return sent
}
