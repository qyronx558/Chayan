import Link from "next/link"
import { POPULAR_COUNTRIES } from "@/lib/private-jobs/popular-countries"
import { SectionHeader } from "./shared"

/** Private jobs outside India, one tap per country. */
export function CountryJobs() {
  return (
    <section className="cj-section pt-0 sm:pt-0">
      <div className="cj-container">
        <SectionHeader title="Private jobs in other countries" subtitle="Openings outside India. Check the visa and work permit rules before you apply." href="/private-jobs" linkLabel="All private jobs" />
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-6">
          {POPULAR_COUNTRIES.map(({ code, label, href }) => (
            <li key={code}>
              <Link prefetch={false} href={href} className="cj-card cj-card-link flex h-full min-h-14 items-center gap-2.5 p-2.5">
                <span className="cj-tile h-9 w-9 text-xs font-bold" aria-hidden>{code}</span>
                <span className="min-w-0 text-sm font-semibold leading-snug text-foreground">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
