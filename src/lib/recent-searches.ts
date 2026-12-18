/** Recent searches, kept on this device and shared by the search page and the quick search. */
const RECENT_KEY = "cj-recent-searches"
const MAX = 8

export function loadRecentSearches(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]")
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : []
  } catch {
    return []
  }
}

export function saveRecentSearch(q: string): string[] {
  const t = q.trim()
  if (t.length < 2) return loadRecentSearches()
  const next = [t, ...loadRecentSearches().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the search still works.
  }
  return next
}

export function clearRecentSearches() {
  try {
    localStorage.removeItem(RECENT_KEY)
  } catch {
    // Nothing to clear.
  }
}
