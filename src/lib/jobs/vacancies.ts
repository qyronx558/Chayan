export interface VacancyRow {
  post: string
  category: string | null
  count: number
}

/** Reads the stored vacancy table; incomplete rows are left out. */
export function parseVacancyRows(stored: unknown): VacancyRow[] {
  if (!Array.isArray(stored)) return []
  return stored.flatMap((entry) => {
    const { post, category, count } = (entry ?? {}) as Record<string, unknown>
    if (typeof post !== "string" || !post.trim() || typeof count !== "number") return []
    return [{ post, category: typeof category === "string" && category ? category : null, count }]
  })
}
