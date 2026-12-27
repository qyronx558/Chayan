import { isApplicationPage, isDocumentUrl, parseOfficialLinks, type OfficialLink } from "@/lib/links/official-links"

export interface LinkedJob {
  applyLink: string | null
  officialWebsite: string | null
  officialNotification: string | null
  officialLinks: unknown
}

/** Moves an address out of the Apply button when it is a file or a general home page; null when nothing is wrong. */
export function repairApplyLink(job: LinkedJob): { changes: Record<string, unknown>; reason: string } | null {
  const { applyLink } = job
  if (!applyLink || isApplicationPage(applyLink)) return null
  const links = parseOfficialLinks(job.officialLinks)
  const isFile = isDocumentUrl(applyLink)
  if (isFile) {
    const role = applyLink === job.officialNotification ? "notification" : "other"
    return { changes: { applyLink: null, officialLinks: withLink(links, { role, label: "", url: applyLink }) }, reason: "Apply link opened a file, not a form" }
  }
  return { changes: { applyLink: null, officialWebsite: job.officialWebsite ?? applyLink }, reason: "Apply link opened a general home page" }
}

function withLink(links: OfficialLink[], link: OfficialLink): OfficialLink[] {
  return links.some((known) => known.url === link.url) ? links : [...links, link]
}
