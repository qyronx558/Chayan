import type { DocKind } from "@/lib/doc-state"
import { isDocumentUrl, linkWithRole, type LinkRole, type OfficialLink } from "./official-links"

export interface DocumentAction {
  url: string
  label: string
  /** Our own viewer, for files only: a login page must open on the official site to work. */
  viewerHref: string | null
}

const PAGE_LABEL: Record<DocKind, string> = {
  result: "Check result",
  "admit-card": "Download admit card",
  "answer-key": "Open answer key",
  syllabus: "Open syllabus",
  admission: "Open notification",
}

const EXTRA_BUTTONS: Partial<Record<DocKind, { role: LinkRole; label: string }[]>> = {
  admission: [{ role: "admission", label: "Apply for admission" }],
  "answer-key": [{ role: "objection", label: "Raise an objection" }],
}

interface Source {
  kind: DocKind
  links: OfficialLink[]
  fileUrl: string | null | undefined
  fileLabel: string
  viewerHref: string | null
}

export function primaryDocumentAction({ kind, links, fileUrl, fileLabel, viewerHref }: Source): DocumentAction | null {
  const url = fileUrl || (kind === "admission" ? undefined : linkWithRole(links, kind)?.url)
  if (!url) return null
  if (isDocumentUrl(url)) return { url, label: fileLabel, viewerHref: fileUrl ? viewerHref : null }
  return { url, label: PAGE_LABEL[kind], viewerHref: null }
}

export function extraDocumentActions(kind: DocKind, links: OfficialLink[]): { url: string; label: string }[] {
  return (EXTRA_BUTTONS[kind] ?? []).flatMap(({ role, label }) => {
    const link = linkWithRole(links, role)
    return link && !isDocumentUrl(link.url) ? [{ url: link.url, label }] : []
  })
}
