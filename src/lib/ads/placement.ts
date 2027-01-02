const BLOCKED_PREFIXES = [
  "/admin",
  "/api",
  "/applications",
  "/blog/search",
  "/bookmarks",
  "/browse",
  "/connect",
  "/employer",
  "/profile",
  "/unsubscribe",
  "/following",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
]

const VIEWER_OR_IFRAME_PAGE = /^\/(?:[^/]+\/)+(?:view|start|apply)$/

function hasPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

export function canShowAds(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname
  if (BLOCKED_PREFIXES.some((prefix) => hasPrefix(path, prefix))) return false
  return !VIEWER_OR_IFRAME_PAGE.test(path)
}

export function documentBlocksAds(doc: Pick<Document, "querySelector">): boolean {
  if (doc.querySelector("[data-no-ads]")) return true
  const robots = doc.querySelector('meta[name="robots"]')?.getAttribute("content") ?? ""
  return /noindex/i.test(robots)
}
