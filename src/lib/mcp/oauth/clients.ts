import { z } from "zod"
import { openNote, sealNote } from "@/lib/two-factor"

/**
 * Apps that may ask for access. Registration is open, as Claude requires, so it stores
 * nothing: the client id is a sealed note that carries the app's own return addresses.
 */

const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback"
const LOOPBACK_CALLBACK = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/callback$/
const CLIENT_LIFETIME_SEC = 10 * 365 * 86_400

export const registrationSchema = z.object({
  redirect_uris: z.array(z.string().max(300).refine(isAllowedRedirect, "This return address is not allowed")).min(1).max(5),
})

/** A sign-in code may only ever travel to Claude itself, or to Claude Code on the admin's own computer. */
export function isAllowedRedirect(uri: string): boolean {
  return uri === CLAUDE_CALLBACK || LOOPBACK_CALLBACK.test(uri)
}

/** Named by where the code goes, because the name an app gives itself proves nothing. */
export const clientNameFor = (redirectUri: string) => (redirectUri === CLAUDE_CALLBACK ? "Claude" : "Claude Code on a computer")

export function issueClientId(redirectUris: string[]): Promise<string> {
  return sealNote("mcp-client", { redirectUris: redirectUris.join(" ") }, CLIENT_LIFETIME_SEC)
}

const withoutPort = (uri: string) => uri.replace(LOOPBACK_CALLBACK, "http://$1/callback")

/** Loopback ports change on every sign-in, so they are left out of the comparison. */
export async function isRegisteredRedirect(clientId: string, redirectUri: string): Promise<boolean> {
  const client = await openNote("mcp-client", clientId)
  if (typeof client?.redirectUris !== "string" || !isAllowedRedirect(redirectUri)) return false
  return client.redirectUris.split(" ").map(withoutPort).includes(withoutPort(redirectUri))
}
