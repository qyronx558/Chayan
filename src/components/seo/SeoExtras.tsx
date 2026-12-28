import Link from "next/link"
import { getPageSeo } from "@/lib/seo/public"
import { safeJsonLd } from "@/lib/utils"
import type { SeoEntityType } from "@/lib/seo/types"

/**
 * Optional blocks a super admin writes in Admin → SEO for one page. Both render
 * nothing (and cost one cached lookup per regeneration) when no override exists.
 */

/** Short direct answer near the top of the page: what AI engines and featured snippets quote. */
export async function SeoSummary({ entityType, entityId, className = "mb-6" }: { entityType: SeoEntityType; entityId: string; className?: string }) {
  const seo = await getPageSeo(entityType, entityId)
  if (!seo?.tldr) return null
  return (
    <section aria-label="Quick answer" className={`rounded-xl border border-border bg-muted/40 px-4 py-3 ${className}`}>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Quick answer</p>
      <p className="text-sm leading-relaxed text-foreground">{seo.tldr}</p>
    </section>
  )
}

/** "Related" internal links (written by the SEO autopilot's links agent, or a super admin). */
function SeoRelated({ links }: { links: { path: string; title: string }[] }) {
  if (!links.length) return null
  return (
    <nav aria-label="Related pages" className="mt-8">
      <h2 className="mb-3 text-lg font-semibold">Related</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {links.map((l) => (
          <li key={l.path}>
            <Link prefetch={false} href={l.path} className="block rounded-lg border border-border px-3 py-2 text-sm leading-snug text-foreground transition-colors hover:border-foreground/40 hover:bg-muted/40">
              {l.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** FAQ block + FAQPage structured data, followed by the page's related links. */
export async function SeoFaq({ entityType, entityId, jsonLd = true, className = "mt-10" }: { entityType: SeoEntityType; entityId: string; jsonLd?: boolean; className?: string }) {
  const seo = await getPageSeo(entityType, entityId)
  if (!seo) return null
  if (!seo.faq.length) return seo.relatedLinks.length ? <div className={className}><SeoRelated links={seo.relatedLinks} /></div> : null
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: seo.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  }
  return (
    <section aria-label="Frequently asked questions" className={className}>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(ld) }} />}
      <h2 className="mb-3 text-lg font-semibold">Frequently asked questions</h2>
      <div className="divide-y divide-border rounded-xl border border-border">
        {seo.faq.map((f, i) => (
          <details key={i} className="group px-4 py-3" open={i === 0}>
            <summary className="cursor-pointer list-none font-medium marker:hidden">{f.q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
      <SeoRelated links={seo.relatedLinks} />
    </section>
  )
}
