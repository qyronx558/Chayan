import Link from "next/link"
import { siteConfig } from "@/lib/constants"
import { blogUrl, latestUrl, QUICKX, topicUrl } from "@/lib/quickx/brand"
import type { Topic } from "@/lib/quickx/stories"
import { Logo } from "./Logo"

const ABOUT_LINKS = [
  { label: `About ${QUICKX.name}`, href: blogUrl("/about") },
  { label: "Corrections", href: blogUrl("/about#corrections") },
  { label: "Editorial policy", href: "/editorial-policy" },
  { label: "Contact", href: "/contact" },
  { label: "RSS", href: "/rss/blog" },
]

const LEGAL_LINKS = [
  { label: "Privacy", href: "/privacy" },
  { label: "Cookies", href: "/cookie-policy" },
  { label: "Terms", href: "/terms" },
  { label: "Disclaimer", href: "/disclaimer" },
  { label: "Copyright", href: "/copyright" },
]

interface FooterLink {
  label: string
  href: string
}

function LinkColumn({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div>
      <h2>{title}</h2>
      <ul>
        {links.map(({ label, href }) => (
          <li key={href}>
            <Link prefetch={false} href={href}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Colophon({ topics }: { topics: Topic[] }) {
  const topicLinks = [{ label: "Latest", href: latestUrl() }, ...topics.map(({ name, slug }) => ({ label: name, href: topicUrl(slug) }))]
  return (
    <footer className="qx-colophon">
      <div className="qx-container">
        <div className="qx-colophon-grid">
          <div className="qx-colophon-brand">
            <Logo />
            <p>{QUICKX.tagline}</p>
            <p>
              A <Link href="/">{siteConfig.name}</Link> publication, made in India.
            </p>
          </div>
          <nav aria-label="Footer" className="contents">
            <LinkColumn title="Topics" links={topicLinks} />
            <LinkColumn title={QUICKX.name} links={ABOUT_LINKS} />
            <LinkColumn title="Legal" links={LEGAL_LINKS} />
          </nav>
        </div>
      </div>
    </footer>
  )
}
