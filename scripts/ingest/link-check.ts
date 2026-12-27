import { isApplicationPage, isHomePage, type OfficialLink } from "../../src/lib/links/official-links"
import { politeGet } from "./http"

export interface OpenedPage {
  status: number
  url: string
  contentType: string
}

export type OpenPage = (url: string) => Promise<OpenedPage>

const GONE = new Set([404, 410])
const openPolitely: OpenPage = (url) => politeGet(url, { retries: 1, maxBytes: 15_000_000 })

/**
 * Opens every link and corrects its role. A site that refuses or times out proves nothing,
 * so that link stays: its exact address is printed in the official notice.
 */
export async function checkLinks(links: OfficialLink[], open: OpenPage = openPolitely): Promise<OfficialLink[]> {
  const checked: OfficialLink[] = []
  for (const link of links) {
    const page = await open(link.url).catch(() => null)
    const kept = page ? correctLink(link, page) : link
    if (kept) checked.push(kept)
  }
  return checked
}

export function correctLink(link: OfficialLink, page: OpenedPage): OfficialLink | null {
  if (GONE.has(page.status)) return null
  if (link.role !== "apply" && link.role !== "admission") return link
  if (/application\/(pdf|msword|vnd)/i.test(page.contentType)) return { ...link, role: "application-form", label: "" }
  const landsOnHome = isHomePage(page.url) && !isHomePage(link.url)
  if (landsOnHome || !isApplicationPage(link.url)) return { role: "website", label: "", url: link.url }
  return link
}
