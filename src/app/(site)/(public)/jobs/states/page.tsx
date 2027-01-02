import "@/app/landing.css"
import Link from "next/link"
import type { Metadata } from "next"
import { ChevronRight } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getBaseUrl, safeJsonLd } from "@/lib/utils"
import { statePagePath } from "@/lib/locations"
import { getStateJobCounts } from "@/lib/location-pages"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"

export const revalidate = 86400

const TITLE = "Government Jobs by State & Union Territory — Chayan Jobs"
const DESCRIPTION =
  "Find state government and district-level jobs in all 28 states and 8 union territories of India, plus central government jobs open to everyone."

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${getBaseUrl()}/jobs/states` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${getBaseUrl()}/jobs/states` },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
}

async function getData() {
  try {
    const [states, counts] = await Promise.all([
      prisma.state.findMany({
        where: { districts: { some: {} } },
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true, type: true, _count: { select: { districts: true } } },
      }),
      getStateJobCounts(),
    ])
    return { states, counts }
  } catch (error) {
    // DB unavailable at build time: render an empty shell, ISR fills it in.
    console.error("[jobs/states] failed to load states:", error)
    return { states: [], counts: { byState: new Map<string, number>(), central: 0 } }
  }
}

export default async function StatesIndexPage() {
  const { states, counts } = await getData()
  const groups = [
    { title: "States", items: states.filter((s) => s.type === "STATE") },
    { title: "Union Territories", items: states.filter((s) => s.type === "UNION_TERRITORY") },
  ]

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Jobs", item: `${getBaseUrl()}/jobs` },
      { "@type": "ListItem", position: 3, name: "By state", item: `${getBaseUrl()}/jobs/states` },
    ],
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbLd) }} />
      <div className="cj-container pb-16 pt-5 sm:pt-8">
        <BreadcrumbNav className="mb-5" segments={[{ label: "Jobs", href: "/jobs" }, { label: "By state", href: "/jobs/states" }]} />
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="cj-title">Government jobs by state</h1>
            <p className="mt-1 max-w-2xl text-muted-foreground">Choose your state or union territory to see the jobs you can apply for.</p>
          </div>
          <Link prefetch={false} href="/jobs?level=central" className="cj-btn cj-btn-outline self-start lg:self-auto">
            Central jobs, open to all
            <span className="cj-badge">{counts.central.toLocaleString("en-IN")}</span>
          </Link>
        </header>

        {states.length === 0 ? (
          <p className="cj-card mt-8 p-6 text-muted-foreground">State listings are being prepared. Please check back shortly.</p>
        ) : (
          groups.map((group) =>
            group.items.length ? (
              <section key={group.title} className="mt-10" aria-labelledby={`h-${group.title}`}>
                <h2 id={`h-${group.title}`} className="cj-h2 mb-4">
                  {group.title}
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {group.items.map((s) => {
                    const jobs = counts.byState.get(s.id) ?? 0
                    return (
                      <li key={s.id} className="min-w-0">
                        <Link prefetch={false} href={statePagePath(s.slug)} className="cj-card cj-card-link flex h-full items-center gap-3 p-4">
                          <span className="min-w-0 flex-1">
                            <span className="cj-h3 block text-foreground">{s.name}</span>
                            <span className="cj-small block text-muted-foreground">
                              {jobs > 0 ? `${jobs.toLocaleString("en-IN")} active ${jobs === 1 ? "job" : "jobs"}` : "No active jobs"} · {s._count.districts}{" "}
                              {s._count.districts === 1 ? "district" : "districts"}
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ) : null
          )
        )}
      </div>
    </div>
  )
}
