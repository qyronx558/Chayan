// Shared universal-search helpers used by the hero SearchBar (own inline
// dropdown) and the dedicated /search recommended page. Header SearchDialog
// keeps its own internal copy to avoid touching its keyboard/modal logic.

export type UniversalSearchType =
  | "job"
  | "private_job"
  | "result"
  | "admit_card"
  | "answer_key"
  | "blog"

export interface UniversalSearchItem {
  id: string
  title: string
  type: UniversalSearchType
  slug: string
  subtitle?: string
}

export const UNIVERSAL_TYPE_META: Record<
  UniversalSearchType,
  { label: string; href: string }
> = {
  job: { label: "Govt Jobs", href: "/apply" },
  private_job: { label: "Private Jobs", href: "/private-jobs" },
  result: { label: "Results", href: "/result" },
  admit_card: { label: "Admit Cards", href: "/admit-card" },
  answer_key: { label: "Answer Keys", href: "/answer-key" },
  blog: { label: "Blogs", href: "/blog" },
}

export function universalItemUrl(item: UniversalSearchItem): string {
  return `${UNIVERSAL_TYPE_META[item.type].href}/${item.slug}`
}

interface SearchApiRow {
  id: unknown
  title: unknown
  slug: unknown
  department?: { name?: string } | null
  company?: { name?: string } | null
  category?: { name?: string } | null
}

type SearchApiData = Partial<Record<string, SearchApiRow[]>>

const SEARCH_API_SECTIONS: ReadonlyArray<{ key: string; type: UniversalSearchType; subtitle: (row: SearchApiRow) => string | undefined }> = [
  { key: "jobs", type: "job", subtitle: (row) => row.department?.name },
  { key: "privateJobs", type: "private_job", subtitle: (row) => row.company?.name },
  { key: "results", type: "result", subtitle: (row) => row.department?.name },
  { key: "admitCards", type: "admit_card", subtitle: (row) => row.department?.name },
  { key: "answerKeys", type: "answer_key", subtitle: (row) => row.department?.name },
  { key: "blogs", type: "blog", subtitle: (row) => row.category?.name },
]

export function mapSearchApiToItems(json: unknown): UniversalSearchItem[] {
  const data = (json as { data?: SearchApiData } | null)?.data
  if (!data) return []
  return SEARCH_API_SECTIONS.flatMap(({ key, type, subtitle }) => {
    const rows = data[key]
    if (!Array.isArray(rows)) return []
    return rows.map((row) => ({ id: String(row.id), title: String(row.title), type, slug: String(row.slug), subtitle: subtitle(row) }))
  })
}

export function groupUniversalItems(items: UniversalSearchItem[]) {
  const groups = new Map<UniversalSearchType, UniversalSearchItem[]>()
  for (const item of items) {
    const list = groups.get(item.type) ?? []
    list.push(item)
    groups.set(item.type, list)
  }
  return [...groups.entries()]
}
