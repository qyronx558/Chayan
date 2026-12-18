import Link from "next/link"
import { SectionHeader } from "@/components/home/landing/shared"
import { CompanyLogo } from "@/components/private/CompanyLogo"
import { cleanTitle } from "@/lib/card-helpers"
import { prisma } from "@/lib/prisma"

export async function RelatedJobs({ tags }: { tags: string[] }) {
  const keywords = tags.map((t) => t.toLowerCase()).filter(Boolean).slice(0, 4)
  let jobs: { id: string; title: string; slug: string; department: { name: string } | null; state: { name: string } | null }[] = []

  try {
    if (keywords.length > 0) {
      jobs = await prisma.job.findMany({
        where: {
          OR: keywords.flatMap((k) => [
            { title: { contains: k, mode: "insensitive" } },
            { education: { contains: k, mode: "insensitive" } },
          ]),
        },
        take: 3,
        orderBy: { createdAt: "desc" },
        select: { id: true, title: true, slug: true, department: { select: { name: true } }, state: { select: { name: true } } },
      })
    }
    if (jobs.length === 0) {
      jobs = await prisma.job.findMany({
        take: 3,
        orderBy: { createdAt: "desc" },
        select: { id: true, title: true, slug: true, department: { select: { name: true } }, state: { select: { name: true } } },
      })
    }
  } catch {
    return null
  }

  if (jobs.length === 0) return null

  return (
    <section className="mt-12 print:hidden" aria-label="Related jobs">
      <SectionHeader title="Related jobs" href="/jobs" linkLabel="All jobs" className="mb-4" />
      <ul className="grid gap-3 sm:gap-4 md:grid-cols-3">
        {jobs.map((j) => (
          <li key={j.id} className="min-w-0">
            <Link href={`/apply/${j.slug}`} className="cj-card cj-card-link flex h-full items-start gap-3.5 p-4 sm:p-5">
              <CompanyLogo name={j.department?.name ?? "Government"} />
              <span className="min-w-0">
                <span className="cj-h3 line-clamp-2 text-foreground">{cleanTitle(j.title)}</span>
                <span className="mt-1 block truncate text-sm text-muted-foreground">{[j.department?.name, j.state?.name].filter(Boolean).join(" · ")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
