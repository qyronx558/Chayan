import { cache } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { ExamStatus } from "@/components/exams/ExamStatus"
import { PastDates } from "@/components/exams/PastDates"
import { FollowButton } from "@/components/push/FollowButton"
import { DetailSection } from "@/components/shared/DetailSection"
import { ImportantLinks } from "@/components/shared/ImportantLinks"
import { EXAM_GUIDANCE } from "@/lib/exams/guidance"
import { EVENT_WORDS, examStage, stageHeadline } from "@/lib/exams/stage"
import { importantLinkRows } from "@/lib/links/official-links"
import { prisma } from "@/lib/prisma"
import { formatDate, getBaseUrl, safeJsonLd } from "@/lib/utils"
import "@/app/landing.css"

export const revalidate = 2592000

interface Props {
  params: Promise<{ slug: string }>
}

const getExamEvent = cache((slug: string) =>
  prisma.examEvent.findFirst({ where: { slug, published: true }, include: { exam: true, releases: { orderBy: { year: "desc" } } } }),
)

export function generateStaticParams(): { slug: string }[] {
  return []
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getExamEvent((await params).slug)
  if (!event) return { title: "Exam not found" }
  const headline = stageHeadline(examStage(event, new Date()), event.kind)
  return {
    title: `${event.title} ${event.cycleYear}: ${headline}`,
    description: `${event.title} ${event.cycleYear} date. ${headline}. Real dates of past years with sources, what you need and how to check on the official website.`,
    alternates: { canonical: `${getBaseUrl()}/exams/${event.slug}` },
  }
}

export default async function ExamEventPage({ params }: Props) {
  const event = await getExamEvent((await params).slug)
  if (!event) notFound()

  const { needed, steps } = EXAM_GUIDANCE[event.kind]
  const { noun } = EVENT_WORDS[event.kind]
  const links = importantLinkRows([], { result: event.releaseUrl, notification: event.officialNoticeUrl, website: event.officialSite })
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getBaseUrl() },
      { "@type": "ListItem", position: 2, name: "Exam dates", item: `${getBaseUrl()}/exams` },
      { "@type": "ListItem", position: 3, name: event.title, item: `${getBaseUrl()}/exams/${event.slug}` },
    ],
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container !max-w-3xl space-y-5 pb-16 pt-5 sm:pt-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbs) }} />
        <BreadcrumbNav segments={[{ label: "Exam dates", href: "/exams" }, { label: event.title, href: `/exams/${event.slug}` }]} />
        <header className="cj-card p-5 sm:p-7">
          <p className="cj-small text-muted-foreground">{event.exam.name}</p>
          <h1 className="cj-title mt-2 break-words text-foreground">{event.title} {event.cycleYear}</h1>
          <ExamStatus
            event={{
              kind: event.kind,
              cycleYear: event.cycleYear,
              officialDate: event.officialDate?.toISOString() ?? null,
              officialNoticeUrl: event.officialNoticeUrl,
              releasedAt: event.releasedAt?.toISOString() ?? null,
              releaseUrl: event.releaseUrl,
              releases: event.releases.map(({ year, releasedOn }) => ({ year, releasedOn: releasedOn.toISOString() })),
            }}
            officialSite={event.officialSite}
            builtAt={new Date().getTime()}
          />
          <FollowButton kind="exam" id={event.id} title={`${event.title} ${event.cycleYear}`} path={`/exams/${event.slug}`} className="mt-3 w-full sm:w-auto" />
          <p className="cj-small mt-4 text-muted-foreground">Facts last changed on {formatDate(event.factsChangedAt)}</p>
        </header>

        {event.releases.length > 0 && (
          <DetailSection id="past-dates" title={`When the ${noun} came in past years`}>
            <PastDates releases={event.releases} />
          </DetailSection>
        )}

        <DetailSection id="needed" title="What you need">
          <p>{needed}</p>
        </DetailSection>

        <DetailSection id="steps" title="What to do, step by step">
          <ol className="list-decimal space-y-2 pl-5">
            {steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </DetailSection>

        <DetailSection id="links" title="Important links">
          <ImportantLinks rows={links} />
        </DetailSection>
      </div>
    </div>
  )
}
