import { createHash } from "node:crypto"
import type { SeoDoc } from "@/lib/seo/types"
import { SEO_LAYER_FIELDS } from "./registry"
import type { AgentId } from "./types"

/**
 * Fingerprint of what a draft was based on: the page's text and the fields the
 * agent writes. Apply recomputes it; if it differs, someone edited the page after
 * the draft and the proposal is marked STALE instead of overwriting their work.
 */
export function sourceFingerprint(agent: AgentId, doc: Pick<SeoDoc, "title" | "body" | "summary">, overrides: Record<string, unknown>, content?: Record<string, string | null>): string {
  const fields = Object.fromEntries(SEO_LAYER_FIELDS[agent].map((f) => [f, overrides[f] ?? null]))
  return createHash("sha256")
    .update(JSON.stringify({ t: doc.title, b: doc.body, s: doc.summary ?? null, f: fields, c: content ?? null }))
    .digest("hex")
    .slice(0, 32)
}
