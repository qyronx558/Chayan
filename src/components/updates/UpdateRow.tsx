"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { FileDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { cleanTitle } from "@/lib/card-helpers"
import type { DocKind } from "@/lib/doc-state"
import { CardShareButton } from "@/components/ui/card-actions"
import { KindTile } from "@/components/updates/KindTile"
import { DOC_KIND } from "@/components/updates/kinds"

export interface UpdateStatus {
  label: string
  tone: "good" | "urgent" | "muted"
}

/** Classes that fit the shared save button into the corner of a row. */
export const ROW_SAVE_BUTTON = "!h-11 !w-11 !rounded-full !border-0 !bg-transparent"

/**
 * One result, admit card, answer key, admission or syllabus. Date, name, body
 * and status sit in the same place for every kind, so the lists read the same.
 */
export function UpdateRow({
  kind,
  href,
  title: rawTitle,
  department,
  date,
  facts = [],
  status,
  download,
  track,
  save,
}: {
  kind: DocKind
  href: string
  title: string
  department: string
  /** Shown as the calendar tile; `facts` should name it in words. */
  date?: string | null
  facts?: ReactNode[]
  status?: UpdateStatus | null
  download?: { href: string; label: string } | null
  track?: ReactNode
  save?: ReactNode
}) {
  const title = cleanTitle(rawTitle)

  return (
    <article className="cj-card cj-card-link relative flex h-full flex-col p-4 sm:p-5">
      <div className="flex gap-4">
        <KindTile kind={DOC_KIND[kind]} date={date} />
        <div className={cn("min-w-0 flex-1", save && "pr-9")}>
          <h2 className="cj-h3 text-foreground">
            <Link prefetch={false}
              href={href}
              className="line-clamp-2 outline-none after:absolute after:inset-0 after:rounded-[16px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-[var(--color-focus)]"
            >
              {title}
            </Link>
          </h2>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">{department}</p>
          {facts.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm text-foreground">
              {facts.map((fact, i) => (
                <li key={i} className="line-clamp-2 break-words">
                  {fact}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3.5">
        {status && <span className={cn("cj-badge", status.tone === "good" && "cj-badge-good", status.tone === "urgent" && "cj-badge-urgent")}>{status.label}</span>}
        {/* Above the stretched link so it stays clickable. */}
        <span className="relative z-10 -mr-2 ml-auto flex items-center sm:-mr-2.5">
          {download && (
            <a href={download.href} target="_blank" rel="noopener noreferrer" aria-label={`${download.label}: ${title}`} className="cj-btn cj-btn-outline !px-4">
              <FileDown className="h-4 w-4" aria-hidden />
              {download.label}
            </a>
          )}
          {track}
          <CardShareButton title={title} url={href} className={ROW_SAVE_BUTTON} />
        </span>
      </div>

      {save && <div className="absolute right-2.5 top-2.5 z-10">{save}</div>}
    </article>
  )
}

export function UpdateRowSkeleton() {
  return (
    <div className="cj-card p-4 sm:p-5" aria-hidden>
      <div className="flex gap-4">
        <div className="cj-skel h-14 w-14 shrink-0 !rounded-[14px]" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="cj-skel h-4 w-4/5" />
          <div className="cj-skel h-3 w-2/5" />
        </div>
      </div>
      <div className="mt-5 flex items-center justify-between">
        <div className="cj-skel h-6 w-24 !rounded-full" />
        <div className="cj-skel h-9 w-24 !rounded-full" />
      </div>
    </div>
  )
}
