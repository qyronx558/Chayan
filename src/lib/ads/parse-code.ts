import type { BannerUnit, NativeUnit } from "./settings"

/** Adsterra unit keys and script addresses. Strict, because both end up inside an ad frame's HTML. */
export const AD_KEY = /^[a-f0-9]{32}$/
export const AD_SCRIPT_URL = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[\w./-]+$/i

export type ParsedAdCode = Omit<BannerUnit, "id" | "name"> | Omit<NativeUnit, "id" | "name">
export type ParseResult = { ok: true; unit: ParsedAdCode } | { ok: false; error: string }

const fail = (error: string): ParseResult => ({ ok: false, error })

function numberOption(code: string, name: string): number {
  return Number(code.match(new RegExp(`['"]${name}['"]\\s*:\\s*(\\d+)`))?.[1])
}

/** Reads the code copied from Adsterra. Only the key, size and script address are kept, never the pasted HTML. */
export function parseAdCode(code: string): ParseResult {
  const src = code.match(/<script[^>]*\ssrc=["']([^"']+)["']/i)?.[1]?.replace(/^\/\//, "https://")
  if (!src || !AD_SCRIPT_URL.test(src)) return fail("Paste the full code from Adsterra, including the <script> part.")

  const bannerKey = code.match(/['"]key['"]\s*:\s*['"]([^'"]+)['"]/)?.[1]
  if (bannerKey) {
    const width = numberOption(code, "width")
    const height = numberOption(code, "height")
    if (!AD_KEY.test(bannerKey) || !src.includes(bannerKey) || !width || !height) return fail("This banner code looks incomplete. Copy it again from Adsterra.")
    return { ok: true, unit: { type: "banner", key: bannerKey, src, width, height } }
  }

  const nativeKey = code.match(/id=["']container-([^"']+)["']/)?.[1]
  if (nativeKey) {
    if (!AD_KEY.test(nativeKey) || !src.includes(nativeKey)) return fail("This native code looks incomplete. Copy it again from Adsterra.")
    return { ok: true, unit: { type: "native", key: nativeKey, src } }
  }
  return fail("Only Banner and Native Banner codes work here. Popunder and Social Bar codes can't be placed in a page.")
}
