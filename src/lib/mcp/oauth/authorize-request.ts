import { z } from "zod"
import { CONSENT_PATH, mcpResource, siteOrigin } from "../config"
import { isRegisteredRedirect } from "./clients"

const paramsSchema = z.object({
  response_type: z.literal("code"),
  client_id: z.string().min(1).max(3000),
  redirect_uri: z.string().max(300),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  code_challenge_method: z.literal("S256"),
  state: z.string().max(2000).optional(),
  resource: z.string().max(300).optional(),
})

export type AuthorizeRequest = z.infer<typeof paramsSchema>

/** Null when anything is off. The caller must then show an error, never redirect. */
export async function readAuthorizeRequest(params: unknown): Promise<AuthorizeRequest | null> {
  const parsed = paramsSchema.safeParse(params)
  if (!parsed.success) return null
  const request = parsed.data
  if (request.resource !== undefined && request.resource !== mcpResource()) return null
  return (await isRegisteredRedirect(request.client_id, request.redirect_uri)) ? request : null
}

export function consentPath(request: AuthorizeRequest): string {
  const entries = Object.entries(request).filter((entry): entry is [string, string] => entry[1] !== undefined)
  return `${CONSENT_PATH}?${new URLSearchParams(entries)}`
}

export function callbackUrl(request: AuthorizeRequest, answer: { code: string } | { error: "access_denied" }): string {
  const url = new URL(request.redirect_uri)
  for (const [name, value] of Object.entries(answer)) url.searchParams.set(name, value)
  if (request.state !== undefined) url.searchParams.set("state", request.state)
  url.searchParams.set("iss", siteOrigin())
  return url.toString()
}
