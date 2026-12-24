export type ListingKind = "jobs" | "private-jobs" | "results" | "admit-cards" | "answer-keys" | "admissions" | "syllabus"

export type ListingFilters = Record<string, string | number | boolean | null | undefined>

/** The first rows of a list, loaded with the page so readers and search engines see them without the list API. */
export interface InitialListing {
  endpoint: string
  /** Which filters the rows belong to, as made by filterKey. */
  filterKey: string
  items: { id: string }[]
  total: number
  totalPages: number
  nextCursor?: string | null
}

/** Filters that are actually set, as text: the order and unset filters make no difference. */
export function filterKey(filters: ListingFilters): string {
  return new URLSearchParams(activeFilters(filters).sort(([a], [b]) => a.localeCompare(b))).toString()
}

export function activeFilters(filters: ListingFilters): [string, string][] {
  return Object.entries(filters)
    .filter(([, value]) => value !== undefined && value !== null && value !== "" && value !== false)
    .map(([name, value]) => [name, String(value)])
}
