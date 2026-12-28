"use client"


import Link from "next/link"
import { useNow } from "@/hooks/useNow"
import { ArrowRight, Check, Info } from "lucide-react"
import { cn, formatDate } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"
import { getDocState, type DocKind, type PrimaryDateMode } from "@/lib/doc-state"
import type { JourneyStage } from "@/lib/doc-journey"
import { shortFact } from "@/lib/job-insights"
import { extraDocumentActions, primaryDocumentAction } from "@/lib/links/document-action"
import { importantLinkRows, parseOfficialLinks } from "@/lib/links/official-links"
import { AdSlot } from "@/components/ads/AdSlot"
import { GutterAd } from "@/components/ads/GutterAd"
import { EntityViewTracker, type TrackedEntityType } from "@/components/analytics/EntityViewTracker"
import { DocumentFileButton } from "@/components/documents/DocumentFileButton"
import { DocumentSideRail } from "@/components/documents/DocumentSideRail"
import { TopicChecklist } from "@/components/documents/TopicChecklist"
import { SectionHeader } from "@/components/home/landing/shared"
import { ApplicationTracker } from "@/components/jobs/ApplicationTracker"
import type { JobFact } from "@/components/jobs/job-facts"
import { FactGrid } from "@/components/jobs/job-ui"
import { FollowButton } from "@/components/push/FollowButton"
import { JobJourney } from "@/components/jobs/JobJourney"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { JOB_PROSE, ROUND_ICON_BUTTON } from "@/components/private/job-list-utils"
import { DetailSection, DetailSectionNav } from "@/components/shared/DetailSection"
import { ImportantLinks } from "@/components/shared/ImportantLinks"
import { RichTextView } from "@/components/shared/RichTextView"
import { KindTile } from "@/components/updates/KindTile"
import { DOC_KIND } from "@/components/updates/kinds"

interface DetailRow {
 label: string
 value: string | null
}

interface LinkRow {
 label: string
 value: string
 href: string
}

interface RelatedItem {
 href: string
 title: string
 department: string
 meta: string | null
}

interface DocumentDetailProps {
 kind: DocKind
 title: string
 department: string
 category?: string | null
 description?: string | null
 rows: DetailRow[]
 linkRows?: LinkRow[]
 list?: { label: string; items: string[] } | null
 downloadUrl?: string | null
 downloadLabel: string
 /** Fullscreen viewer route (e.g. `/result/[slug]/view`). Used only when a download URL exists. */
 viewerHref?: string | null
 countdownDate?: string | null
 countdownLabel?: string
 bookmarkId?: { type: "result" | "admit-card"; id: string } | null
 bookmarkSyllabusId?: string | null
 application?: { type: "admission"; id: string } | null
 followJob?: { id: string; title: string; slug: string } | null
 relatedTitle: string
 relatedItems: RelatedItem[]
 primaryDate?: string | null
 primaryDateLabel?: string
 primaryDateMode?: PrimaryDateMode
 windowStart?: string | null
 publishedAt?: string | null
 tracking?: { entityType: TrackedEntityType; entityId: string } | null
 /** Notification -> syllabus -> admit card -> answer key -> result, built from the linked job. */
 journey?: JourneyStage[] | null
 /** Stored JSON, read with parseOfficialLinks. */
 officialLinks?: unknown
 /** When the stored page was built (ms). */
 builtAt: number
}

const KIND_CONFIG: Record<DocKind, { badge: string; listHref: string; listLabel: string }> = {
 result: { badge: "Result", listHref: "/results", listLabel: "All results" },
 "admit-card": { badge: "Admit card", listHref: "/admit-cards", listLabel: "All admit cards" },
 "answer-key": { badge: "Answer key", listHref: "/answer-keys", listLabel: "All answer keys" },
 syllabus: { badge: "Syllabus", listHref: "/syllabus", listLabel: "All syllabi" },
 admission: { badge: "Admission", listHref: "/admissions", listLabel: "All admissions" },
}

/** General, kind-level guidance only - never presented as notice-specific facts. */
const GUIDE: Partial<Record<DocKind, { title: string; items: string[] }>> = {
 "admit-card": {
  title: "Exam-day checklist",
  items: [
   "Printed admit card - check name, roll number, centre and reporting time.",
   "Original photo ID of the type named in the notice.",
   "Passport-size photographs, if the notice asks for them.",
   "Reach the centre early; gates usually close before the exam starts.",
  ],
 },
 result: {
  title: "After the result",
  items: [
   "Search your roll number or name inside the official PDF.",
   "Note the cut-off and merit details if they are published.",
   "Watch the official site for document verification or next-stage dates.",
   "Save the PDF - you may need it later.",
  ],
 },
 "answer-key": {
  title: "Using this answer key",
  items: [
   "Match your marked responses against the key.",
   "Work out your score using the marking scheme in the notice.",
   "If objections are allowed, raise them on the official site within the window.",
   "A provisional key can change - watch for the final key.",
  ],
 },
 admission: {
  title: "Before you apply",
  items: [
   "Read eligibility and fee details in the official notification.",
   "Keep scanned documents and a recent photograph ready.",
   "Apply well before the last date - servers get slow near the deadline.",
  ],
 },
}

export function DocumentDetail({
 kind, title: rawTitle, department, category, description, rows, linkRows = [], list, downloadUrl: fileUrl, downloadLabel: fileLabel,
 viewerHref: fileViewerHref = null, countdownDate, bookmarkId, bookmarkSyllabusId, application, followJob,
 relatedTitle, relatedItems, primaryDate = null, primaryDateMode = "date", windowStart = null,
 publishedAt = null, tracking = null, journey = null, officialLinks, builtAt,
}: DocumentDetailProps) {
 const config = KIND_CONFIG[kind]
 const title = cleanTitle(rawTitle)
 const now = useNow(builtAt)

 const links = parseOfficialLinks(officialLinks)
 const primary = primaryDocumentAction({ kind, links, fileUrl, fileLabel, viewerHref: fileViewerHref })
 const extraActions = extraDocumentActions(kind, links)
 const linkList = importantLinkRows(links)
 const hasFile = Boolean(primary)
 /* One comma-separated line is really a list of topics. */
 const topics = (() => {
  const items = list?.items ?? []
  return items.length === 1 && /[,;]/.test(items[0]) ? items[0].split(/[,;]\s*/).map((t) => t.trim()).filter(Boolean) : items
 })()
 const dateForState = kind === "admission" ? (countdownDate ?? primaryDate) : primaryDate
 const state = getDocState({ kind, hasFile, hasContent: hasFile || topics.length > 0, primaryDate: dateForState ?? null, primaryDateMode, windowStart, nowMs: now })

 /* Department + category are already in the header; the rest become facts (short) or sections (long). */
 /* A status that only says "published/available" repeats the status pill, so keep informative ones (Provisional, Final...). */
 const GENERIC_STATUS = /^(published|available|active|out|declared|released|live|open)$/i
 const dataRows = rows.filter((r) => r.value && !/^(department|category)$/i.test(r.label) && !(/status/i.test(r.label) && GENERIC_STATUS.test(r.value.trim())))
 const primaryFormatted = dateForState ? formatDate(dateForState) : null
 const facts: JobFact[] = dataRows.flatMap((r) => {
  const value = shortFact(r.value, 44)
  if (!value) return []
  const isPrimary = r.value === primaryFormatted
  const note = !isPrimary ? null
   : primaryDateMode === "since" ? (state.sub?.split(" · ")[0] ?? null)
   : primaryDateMode === "countdown" ? state.headline
   : null
  return [{ label: r.label, value, note: note ?? undefined, urgent: isPrimary && state.tone === "hot" }]
 })
 const longRows = dataRows.filter((r) => !shortFact(r.value, 44))

 /* Post-release guidance only makes sense once the document is out; admit-card/admission prep is useful beforehand. */
 const guideShown = Boolean(GUIDE[kind]) && (kind === "admit-card" || kind === "admission" || state.tone === "ok")
 const guide = guideShown ? GUIDE[kind] : undefined
 const sections = [
  { id: "topics", label: list?.label || "Topics", show: topics.length > 0 },
  ...longRows.map((r, i) => ({ id: `row-${i}`, label: r.label, show: true })),
  { id: "about", label: "About", show: Boolean(description) },
  { id: "guide", label: GUIDE[kind]?.title ?? "", show: Boolean(guideShown) },
  { id: "links", label: "Links", show: linkList.length > 0 },
  { id: "journey", label: "Progress", show: Boolean(journey) },
 ].filter((s) => s.show)

 const actions = (
  <>
   {application && <ApplicationTracker jobId={application.id} type="admission" variant="pill" />}
   {followJob && <FollowButton kind="job" id={followJob.id} title={followJob.title} path={`/apply/${followJob.slug}`} />}
   {bookmarkSyllabusId && <BookmarkButton syllabusId={bookmarkSyllabusId} className={ROUND_ICON_BUTTON} />}
   {bookmarkId && (
    <BookmarkButton
     resultId={bookmarkId.type === "result" ? bookmarkId.id : undefined}
     admitCardId={bookmarkId.type === "admit-card" ? bookmarkId.id : undefined}
     className={ROUND_ICON_BUTTON}
    />
   )}
  </>
 )

 return (
  <div>
   {tracking && <EntityViewTracker entityType={tracking.entityType} entityId={tracking.entityId} />}

   {/* Rail and content only: the sticky rail must never share a grid with anything below it. */}
   <div className="relative grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <GutterAd />
    <div className="min-w-0 space-y-5">
     <header className="cj-card p-5 sm:p-7">
      <div className="flex items-center gap-4">
       <KindTile kind={DOC_KIND[kind]} />
       <div className="min-w-0 flex-1">
        <p className="cj-small text-muted-foreground">{category ? `${config.badge} · ${category}` : config.badge}</p>
        <p className="font-semibold text-foreground">{department}</p>
       </div>
       <span className={cn("cj-badge shrink-0", state.tone === "hot" && "cj-badge-urgent", state.tone === "ok" && "cj-badge-good")}>{state.pill}</span>
      </div>

      <h1 className="cj-title mt-5 break-words text-foreground">{title}</h1>

      {linkRows.map((l) => (
       <Link prefetch={false} key={l.label} href={l.href} className="cj-link mt-3 min-h-9 max-w-full !font-medium text-muted-foreground hover:text-foreground">
        <span className="truncate">
         {l.label}: <span className="text-foreground">{cleanTitle(l.value)}</span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
       </Link>
      ))}

      {facts.length > 0 && <FactGrid facts={facts} className="mt-6 border-t border-[var(--cj-border)] pt-5" />}

      {/* Phones and tablets: on desktop these sit in the side rail. */}
      <div className="mt-5 flex flex-wrap items-center gap-2 empty:hidden lg:hidden print:hidden">{actions}</div>
     </header>

     <DetailSectionNav label={`${config.badge} sections`} sections={sections} />

     {topics.length > 0 && (
      <DetailSection id="topics" title={list?.label || "Topics"}>
       <TopicChecklist storageKey={tracking?.entityId ?? rawTitle} items={topics} />
      </DetailSection>
     )}

     {longRows.map((r, i) => (
      <DetailSection key={r.label} id={`row-${i}`} title={r.label}>
       <div className={JOB_PROSE}>
        <RichTextView html={r.value} />
       </div>
      </DetailSection>
     ))}

     {description && (
      <DetailSection id="about" title={`About this ${config.badge.toLowerCase()}`}>
       <div className={JOB_PROSE}>
        <RichTextView html={description} />
       </div>
      </DetailSection>
     )}

     {sections.length > 0 && <AdSlot position="content" />}

     {guide && (
      <DetailSection id="guide" title={guide.title}>
       <ul className="space-y-3">
        {guide.items.map((g) => (
         <li key={g} className="flex items-start gap-3 text-foreground">
          <Check className="mt-1 h-4 w-4 shrink-0 text-ap-good" aria-hidden />
          {g}
         </li>
        ))}
       </ul>
       <p className="cj-small mt-4 text-muted-foreground">General guidance. The official notice always comes first.</p>
      </DetailSection>
     )}

     {linkList.length > 0 && (
      <DetailSection id="links" title="Important links">
       <ImportantLinks rows={linkList} />
      </DetailSection>
     )}

     {journey && (
      <DetailSection id="journey" title="Recruitment progress">
       <JobJourney stages={journey} />
      </DetailSection>
     )}

     {facts.length === 0 && sections.length === 0 && !hasFile && (
      <div className="cj-card flex items-start gap-3.5 p-5 text-muted-foreground">
       <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
       <p>The details of this {config.badge.toLowerCase()} are not published yet. Please check back soon.</p>
      </div>
     )}
    </div>

    <DocumentSideRail
     title={title}
     department={department}
     primary={primary}
     extraActions={extraActions}
     publishedAt={publishedAt}
     state={state}
     actions={actions}
    />
   </div>

   <AdSlot position="end" className="mt-10" />

   {relatedItems.length > 0 && (
    <section className="mt-12">
     <SectionHeader title={relatedTitle} href={config.listHref} linkLabel={config.listLabel} className="mb-4" />
     <ul className="grid gap-3 sm:gap-4 md:grid-cols-2">
      {relatedItems.map((item) => (
       <li key={item.href} className="min-w-0">
        <Link prefetch={false} href={item.href} className="cj-card cj-card-link flex h-full items-start gap-4 p-4 sm:p-5">
         <KindTile kind={DOC_KIND[kind]} className="!h-11 !w-11 [&_svg]:!h-5 [&_svg]:!w-5" />
         <span className="min-w-0">
          <span className="cj-h3 line-clamp-2 text-foreground">{cleanTitle(item.title)}</span>
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{item.department}</span>
          {item.meta && <span className="cj-small mt-1 line-clamp-2 text-muted-foreground">{item.meta}</span>}
         </span>
        </Link>
       </li>
      ))}
     </ul>
    </section>
   )}

   {/* Phones and tablets: the file stays within thumb reach. */}
   {primary && (
    <div className="sticky bottom-0 z-40 -mx-4 mt-5 border-t border-[var(--cj-border)] bg-background sm:-mx-6 lg:hidden print:hidden">
     <div className="flex items-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 sm:px-6">
      <div className="min-w-0 flex-1">
       <p className="truncate text-sm font-semibold text-foreground">{title}</p>
       <p className={cn("cj-small truncate", state.tone === "hot" ? "text-brick" : "text-muted-foreground")}>{state.headline}</p>
      </div>
      <DocumentFileButton downloadUrl={primary.url} viewerHref={primary.viewerHref}>
       Open
      </DocumentFileButton>
     </div>
    </div>
   )}
  </div>
 )
}
