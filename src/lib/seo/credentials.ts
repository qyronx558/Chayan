import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { UserFacingError } from "@/lib/user-facing-error"

/**
 * API keys for the SEO panel, saved by a super admin in Admin → SEO → Settings instead
 * of being set by hand in Vercel and GitHub. They live in SeoSettings.credentials,
 * AES-256-GCM encrypted with a key derived from CRON_SECRET (already set, with the same
 * value, on Vercel and in GitHub Actions), so both the site and the scheduled runner can
 * read them and the database alone cannot. Server env vars still work as a fallback.
 */

export const CREDENTIAL_GROUPS = {
  gsc: { label: "Google Search Console", fields: ["GSC_CLIENT_EMAIL", "GSC_PRIVATE_KEY", "GSC_SITE_URL"] },
  gemini: { label: "Gemini", fields: ["GEMINI_API_KEY"] },
  perplexity: { label: "Perplexity", fields: ["PERPLEXITY_API_KEY"] },
  openai: { label: "OpenAI", fields: ["OPENAI_API_KEY"] },
  telegram: { label: "Telegram", fields: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"] },
} as const

export type CredentialGroup = keyof typeof CREDENTIAL_GROUPS
export type CredentialName = (typeof CREDENTIAL_GROUPS)[CredentialGroup]["fields"][number]
export const CREDENTIAL_NAMES = Object.values(CREDENTIAL_GROUPS).flatMap((g) => g.fields) as CredentialName[]
/** Not secret: shown in full in the panel. */
const PUBLIC_FIELDS = new Set<CredentialName>(["GSC_CLIENT_EMAIL", "GSC_SITE_URL", "TELEGRAM_CHAT_ID"])

export const isCredentialGroup = (g: string): g is CredentialGroup => g in CREDENTIAL_GROUPS

interface Stored {
  v: 1
  /** Fingerprint of the encryption key, to explain a CRON_SECRET mismatch instead of failing silently. */
  kid: string
  data: Partial<Record<CredentialName, string>>
}

function secretKey(): Buffer | null {
  const base = process.env.SEO_SECRETS_KEY || process.env.CRON_SECRET
  return base ? createHash("sha256").update(`seo-credentials|${base}`).digest() : null
}

const kidOf = (key: Buffer) => createHash("sha256").update(key).digest("hex").slice(0, 12)

export function encryptValue(plain: string, key: Buffer): string {
  const iv = randomBytes(12)
  const c = createCipheriv("aes-256-gcm", key, iv)
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()])
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64")).join(".")
}

export function decryptValue(blob: string, key: Buffer): string {
  const [iv, tag, ct] = blob.split(".").map((p) => Buffer.from(p, "base64"))
  const d = createDecipheriv("aes-256-gcm", key, iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8")
}

// ── Cache: one small read per minute per server instance, only on SEO code paths ──

let cache: { at: number; values: Partial<Record<CredentialName, string>>; error: string | null } | null = null
const TTL_MS = 60_000

export async function loadSeoCredentials(force = false): Promise<void> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return
  let values: Partial<Record<CredentialName, string>> = {}
  let error: string | null = null
  try {
    const row = await prisma.seoSettings.findUnique({ where: { id: "default" }, select: { credentials: true } })
    const stored = row?.credentials as Stored | null
    if (stored?.data && Object.keys(stored.data).length) {
      const key = secretKey()
      if (!key) error = "CRON_SECRET is not set here, so keys saved in the panel cannot be read."
      else if (stored.kid !== kidOf(key)) error = "Keys saved in the panel were encrypted with a different CRON_SECRET. Use the same CRON_SECRET on Vercel and GitHub, or save the keys again."
      else {
        for (const [name, blob] of Object.entries(stored.data)) {
          try {
            values[name as CredentialName] = decryptValue(blob!, key)
          } catch {
            error = "A saved key could not be decrypted. Save it again."
          }
        }
      }
    }
  } catch {
    // Table missing or DB unavailable: env vars still work.
    values = {}
  }
  cache = { at: Date.now(), values, error }
}

/** Panel value first, then the server env var. Call loadSeoCredentials() earlier in the request/run. */
export function cred(name: CredentialName): string | undefined {
  return cache?.values[name] || process.env[name] || undefined
}

export function credSource(name: CredentialName): "panel" | "env" | null {
  if (cache?.values[name]) return "panel"
  return process.env[name] ? "env" : null
}

function mask(name: CredentialName, value: string): string {
  if (PUBLIC_FIELDS.has(name)) return value
  return value.length <= 8 ? "••••" : `••••${value.slice(-4)}`
}

export async function credentialStatus() {
  await loadSeoCredentials(true)
  return {
    canSave: !!secretKey(),
    error: cache?.error ?? null,
    groups: (Object.keys(CREDENTIAL_GROUPS) as CredentialGroup[]).map((id) => {
      const g = CREDENTIAL_GROUPS[id]
      const fields = g.fields.map((name) => {
        const v = cred(name)
        return { name, set: !!v, source: credSource(name), preview: v ? mask(name, v) : null }
      })
      return { id, label: g.label, configured: fields.every((f) => f.set), fields }
    }),
  }
}

async function readStored(): Promise<Stored> {
  const key = secretKey()
  if (!key) throw new UserFacingError("Set CRON_SECRET on the server first: it is used to encrypt saved keys.", 503)
  const row = await prisma.seoSettings.findUnique({ where: { id: "default" }, select: { credentials: true } })
  const stored = row?.credentials as Stored | null
  // Keys encrypted with another secret are unreadable: start over rather than mixing.
  return stored?.kid === kidOf(key) ? stored : { v: 1, kid: kidOf(key), data: {} }
}

async function writeStored(stored: Stored, userId: string | null) {
  const credentials = stored as unknown as Prisma.InputJsonValue
  await prisma.seoSettings.upsert({
    where: { id: "default" },
    create: { id: "default", credentials, updatedById: userId },
    update: { credentials, updatedById: userId },
  })
  await loadSeoCredentials(true)
}

/** Saves the given fields (empty values are ignored, so unchanged secrets need not be re-typed). */
export async function saveCredentials(group: CredentialGroup, values: Partial<Record<CredentialName, string>>, userId: string | null) {
  const allowed = CREDENTIAL_GROUPS[group].fields as readonly CredentialName[]
  const stored = await readStored()
  const key = secretKey()!
  let changed = 0
  for (const name of allowed) {
    const v = values[name]?.trim()
    if (v) {
      stored.data[name] = encryptValue(v, key)
      changed++
    }
  }
  if (changed) await writeStored(stored, userId)
  return changed
}

export async function removeCredentials(group: CredentialGroup, userId: string | null) {
  const stored = await readStored()
  for (const name of CREDENTIAL_GROUPS[group].fields) delete stored.data[name]
  await writeStored(stored, userId)
}

/** Accepts a pasted Google service-account JSON key file. */
export function parseServiceAccount(text: string): { GSC_CLIENT_EMAIL: string; GSC_PRIVATE_KEY: string } | null {
  try {
    const j = JSON.parse(text) as { client_email?: string; private_key?: string }
    if (j.client_email && j.private_key?.includes("PRIVATE KEY")) return { GSC_CLIENT_EMAIL: j.client_email, GSC_PRIVATE_KEY: j.private_key }
  } catch {
    // not JSON
  }
  return null
}

/** For tests. */
export function __setCredentialCache(values: Partial<Record<CredentialName, string>> | null) {
  cache = values ? { at: Date.now(), values, error: null } : null
}
