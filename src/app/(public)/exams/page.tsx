import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { examStage, stageHeadline } from "@/lib/exams/stage"
import { prisma } from "@/lib/prisma"
import { getBaseUrl } from "@/lib/utils"
import "@/app/landing.css"

export const revalidate = 86400

export const metadata: Metadata = {
  title: "Exam dates: results, admit cards and exams",
  description: "Official and expected dates of board results, admit cards and exams in India, based on the real dates of past years.",
  alternates: { canonical: `${getBaseUrl()}/exams` },
}

const loadEvents = () => prisma.examEvent.findMany({ where: { published: true }, include: { releases: { select: { year: true, releasedOn: true } } }, orderBy: { title: "asc" }, take: 500 })

export default async function ExamsPage() {
  const now = new Date()
  const events = await loadEvents().catch(() => [])
  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container !max-w-3xl pb-16 pt-5 sm:pt-8">
        <BreadcrumbNav segments={[{ label: "Exam dates", href: "/exams" }]} className="mb-5" />
        <h1 className="cj-title text-foreground">Exam dates</h1>
        <p className="mt-3 text-muted-foreground">Official dates where the organiser has announced one. Otherwise our estimate from the real dates of past years, always marked as expected.</p>
        {events.length === 0 && <p className="cj-card mt-6 p-5 text-muted-foreground">No exam dates are published yet. Please check back soon.</p>}
        <ul className="mt-6 space-y-3">
          {events.map((event) => (
            <li key={event.slug}>
              <Link prefetch={false} href={`/exams/${event.slug}`} className="cj-card cj-card-link flex items-center gap-4 p-4 sm:p-5">
                <span className="min-w-0 flex-1">
                  <span className="cj-h3 block break-words text-foreground">{event.title} {event.cycleYear}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{stageHeadline(examStage(event, now), event.kind)}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
