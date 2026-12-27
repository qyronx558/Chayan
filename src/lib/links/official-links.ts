import { getExternalHostname, normalizeExternalUrl } from "@/lib/apply-room"

export const LINK_ROLES = [
  "apply", "application-form", "notification", "corrigendum", "result", "admit-card",
  "answer-key", "objection", "syllabus", "admission", "website", "other",
] as const
export type LinkRole = (typeof LINK_ROLES)[number]

export interface OfficialLink {
  role: LinkRole
  label: string
  url: string
}

export const LINK_ROLE_LABEL: Record<LinkRole, string> = {
  apply: "Apply online",
  "application-form": "Application form",
  notification: "Official notification",
  corrigendum: "Correction notice",
  result: "Result",
  "admit-card": "Admit card",
  "answer-key": "Answer key",
  objection: "Raise an objection",
  syllabus: "Syllabus",
  admission: "Admission form",
  website: "Official website",
  other: "Official page",
}

const DOCUMENT_PATH = /\.(pdf|docx?|xlsx?|jpe?g|png|zip)$/i
const HOME_PATH = /^\/?((index|default|home)(\.\w+)?)?\/?$/i
/** Portals built only for applications, whose front page is the application page. */
const APPLICATION_HOST = /(^|[.-])(apply|online|recruitment|recruit|reg|registration|register|onlinereg|careers?)([.-]|\d|$)|online\.|^upsconline|^ibpsonline|^ibpsreg|^join/i
const CAREERS_PATH = /\/(careers?|jobs?|openings|current-openings|vacancies|opportunities|join-us|work-with-us)(\.\w+)?\/?$/i

function parse(url: string | null | undefined): URL | null {
  const normalized = normalizeExternalUrl(url)
  return normalized ? new URL(normalized) : null
}

export function isDocumentUrl(url: string | null | undefined): boolean {
  const parsed = parse(url)
  return Boolean(parsed && DOCUMENT_PATH.test(decodePath(parsed.pathname)))
}

function decodePath(pathname: string): string {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

export function isHomePage(url: string | null | undefined): boolean {
  const parsed = parse(url)
  return Boolean(parsed && HOME_PATH.test(parsed.pathname) && !parsed.search && !/^#[!/]./.test(parsed.hash))
}

/** A page where an application can be filled in: never a file, never a general home page. */
export function isApplicationPage(url: string | null | undefined): url is string {
  const parsed = parse(url)
  if (!parsed || isDocumentUrl(url)) return false
  return !isHomePage(url) || APPLICATION_HOST.test(parsed.hostname.replace(/^www\./, ""))
}

/** A company page that lists all jobs instead of one. */
export function isGeneralCareersPage(url: string | null | undefined): boolean {
  const parsed = parse(url)
  if (!parsed) return false
  return isHomePage(url) || (!parsed.search && !parsed.hash && CAREERS_PATH.test(parsed.pathname))
}

/** Reads the stored JSON; anything that is not a usable link is left out. */
export function parseOfficialLinks(stored: unknown): OfficialLink[] {
  if (!Array.isArray(stored)) return []
  return stored.flatMap((entry) => {
    const { role, label, url } = (entry ?? {}) as Partial<Record<keyof OfficialLink, unknown>>
    const normalized = typeof url === "string" ? normalizeExternalUrl(url) : null
    if (!normalized || !LINK_ROLES.includes(role as LinkRole)) return []
    return [{ role: role as LinkRole, label: typeof label === "string" ? label : "", url: normalized }]
  })
}

export function linkWithRole(links: OfficialLink[], role: LinkRole): OfficialLink | undefined {
  return links.find((link) => link.role === role)
}

export interface LinkRow extends OfficialLink {
  host: string
}

/** One row per address, in the order candidates need them. */
export function importantLinkRows(links: OfficialLink[], fallbacks: Partial<Record<LinkRole, string | null>> = {}): LinkRow[] {
  const extra = Object.entries(fallbacks).flatMap(([role, url]) => (url ? [{ role, label: "", url }] : []))
  const all = [...links, ...parseOfficialLinks(extra)]
  const rows = new Map<string, LinkRow>()
  for (const role of LINK_ROLES) {
    for (const link of all.filter((candidate) => candidate.role === role)) {
      if (rows.has(link.url)) continue
      rows.set(link.url, { ...link, label: link.label || LINK_ROLE_LABEL[role], host: getExternalHostname(link.url) })
    }
  }
  return [...rows.values()]
}
