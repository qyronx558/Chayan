import type { ReactNode } from "react"
import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { TOOL_ICONS, TOOL_TINTS } from "@/components/tools/tool-icons"
import type { ToolSlug } from "@/lib/tools/catalog"
import "@/app/landing.css"
import "@/components/tools/tools.css"

export interface ToolFaq {
  q: string
  a: string
}

function faqJsonLd(faq: ToolFaq[]): string {
  const mainEntity = faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))
  return JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity }).replace(/</g, "\\u003c")
}

/** Page frame of every tool: title, the tool, what it does not promise and questions. */
export function ToolShell({ slug, title, subtitle, disclaimer, faq, children }: { slug: ToolSlug; title: string; subtitle: string; disclaimer: string; faq: ToolFaq[]; children: ReactNode }) {
  const Icon = TOOL_ICONS[slug]
  return (
    <div className="cj-home min-h-screen text-foreground">
      <div className="cj-tools" data-tint={TOOL_TINTS[slug]}>
        <header className="tool-hero pb-6 pt-6 sm:pb-8">
          <div className="cj-container">
            <BreadcrumbNav segments={[{ label: "Free tools", href: "/tools" }, { label: title, href: `/tools/${slug}` }]} />
            <div className="mt-6 flex items-start gap-4 sm:items-center sm:gap-5">
              <span className="tool-badge">
                <Icon className="h-7 w-7" aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="cj-title">{title}</h1>
                <p className="cj-lead mt-1 max-w-2xl text-muted-foreground">{subtitle}</p>
              </div>
            </div>
          </div>
        </header>

        <div className="cj-container pb-16">
          {children}

          <p className="mt-8 text-sm leading-relaxed text-muted-foreground">
              ChayanJobs is not a government website. {disclaimer}{" "}
              <Link href="/contact" className="font-semibold text-foreground underline underline-offset-4">
                Report a mistake
              </Link>
          </p>

          <section className="mt-14" aria-labelledby="tool-questions">
            <h2 id="tool-questions" className="cj-h2">
              Common questions
            </h2>
            <div className="mt-5 grid items-start gap-3 lg:grid-cols-2">
              {faq.map(({ q, a }) => (
                <details key={q} className="cj-card group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[16px] px-5 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="px-5 pb-5 leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd(faq) }} />
          </section>
        </div>
      </div>
    </div>
  )
}
