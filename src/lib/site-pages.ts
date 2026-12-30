import { allDocs, groupTitle } from "@/components/docs/registry"
import { ALL_TOOL_PAGES } from "@/lib/tools/catalog"

/** A page that lives in the code, not in the database. */
export interface SitePage {
  kind: "guide" | "tool"
  id: string
  title: string
  url: string
  secondary: string
  body: string
}

export function sitePages(): SitePage[] {
  const guides = allDocs().map(({ meta }): SitePage => ({
    kind: "guide",
    id: meta.slug,
    title: meta.title,
    url: `/docs/${meta.slug}`,
    secondary: groupTitle(meta.group),
    body: [meta.description, ...meta.toc.map((section) => section.title)].join(". "),
  }))
  const tools = ALL_TOOL_PAGES.map((tool): SitePage => ({
    kind: "tool",
    id: tool.slug,
    title: tool.title,
    url: `/tools/${tool.slug}`,
    secondary: "Free tools",
    body: tool.description,
  }))
  return [...guides, ...tools]
}
