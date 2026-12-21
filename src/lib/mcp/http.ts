import { clientIp, ipRules, rateLimit } from "@/lib/rate-limit"

const NO_STORE = { "Cache-Control": "no-store", Pragma: "no-cache" }

export const jsonResponse = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
  Response.json(body, { status: init.status, headers: { ...NO_STORE, ...init.headers } })

export const oauthError = (error: string, description: string, status = 400) => jsonResponse({ error, error_description: description }, { status })

/** Looks the same as a route that does not exist. */
export const notFound = () => jsonResponse({ error: "not_found" }, { status: 404 })

/** Null while the caller is within its limit. */
export async function tooManyRequests(scope: string, request: Request, max: number, windowSec: number): Promise<Response | null> {
  const { ok, retryAfter } = await rateLimit(ipRules(`mcp:${scope}`, clientIp(request), max, windowSec))
  return ok ? null : jsonResponse({ error: "too_many_requests" }, { status: 429, headers: { "Retry-After": String(retryAfter) } })
}

const MAX_FORM_CHARS = 10_000

export async function readForm(request: Request): Promise<URLSearchParams | null> {
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return null
  const text = await request.text()
  return text.length > MAX_FORM_CHARS ? null : new URLSearchParams(text)
}
