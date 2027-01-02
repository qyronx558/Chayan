import Link from "next/link"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"
import { absoluteUrl, safeJsonLd } from "@/lib/utils"

export interface Crumb {
  label: string
  href: string
}

/** Where the page sits in the publication, for readers and for search engines. The last crumb is the page itself. */
export function Crumbs({ trail }: { trail: Crumb[] }) {
  const crumbs = [{ label: QUICKX.name, href: blogUrl() }, ...trail]
  const parents = crumbs.slice(0, -1)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map(({ label, href }, index) => ({ "@type": "ListItem", position: index + 1, name: label, item: absoluteUrl(href) })),
  }
  return (
    <nav aria-label="Breadcrumb" className="qx-crumbs">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <ol>
        {parents.map(({ label, href }) => (
          <li key={href}>
            <Link prefetch={false} href={href}>
              {label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  )
}
