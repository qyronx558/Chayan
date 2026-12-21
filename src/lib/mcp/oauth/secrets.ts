import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

const SECRET_BYTES = 32

const PREFIX = { code: "cjmcp_code_", access: "cjmcp_access_", refresh: "cjmcp_refresh_" } as const
export type SecretKind = keyof typeof PREFIX

export const newSecret = (kind: SecretKind) => `${PREFIX[kind]}${randomBytes(SECRET_BYTES).toString("base64url")}`

export function looksLikeSecret(kind: SecretKind, value: string): boolean {
  return value.startsWith(PREFIX[kind]) && /^[\w-]{43}$/.test(value.slice(PREFIX[kind].length))
}

export const hashSecret = (value: string) => createHash("sha256").update(value).digest("hex")

const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/

/** PKCE S256: proves the app finishing the sign-in is the one that started it. */
export function matchesChallenge(verifier: string, challenge: string): boolean {
  if (!VERIFIER.test(verifier)) return false
  const actual = createHash("sha256").update(verifier).digest()
  const expected = Buffer.from(challenge, "base64url")
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
