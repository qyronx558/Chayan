import { isProduction } from "@/lib/app-env"

const SCRIPT_HOST = "https://bauval.org"

export interface AdUnit {
  key: string
  width: number
  height: number
}

/** Ad units created for chayanjobs.com in the Adsterra dashboard. The keys are public. */
export const AD_UNITS = {
  leaderboard: { key: "e18882288b9c8520f7e4475782a593b2", width: 728, height: 90 },
  rectangle: { key: "0df385f26f83dae089d3a7446a53ea39", width: 300, height: 250 },
  mobileBanner: { key: "e4593afa494f859bf56ed359dd27015c", width: 320, height: 50 },
} as const satisfies Record<string, AdUnit>

const NATIVE_KEY = "65d40857743810d1eaeb1a9afb472121"

export const SOCIAL_BAR_SCRIPT_URL = `${SCRIPT_HOST}/14/419329b6fc13318bffeb6b3165923431`

/** Live site only, so test visits never count as ad views. Set the variable to "false" to turn ads off. */
export const ADSTERRA_ENABLED = isProduction() && process.env.NEXT_PUBLIC_ADSTERRA_ENABLED !== "false"

/** The floating Social Bar is intrusive, so it stays off until asked for. */
export const SOCIAL_BAR_ENABLED = ADSTERRA_ENABLED && process.env.NEXT_PUBLIC_ADSTERRA_SOCIAL_BAR === "true"

/** `strip` is a slim banner between blocks; `box` is the larger ad used inside reading content. */
export type AdFormat = "strip" | "box"

/** The unit that fits the space, or null when none does. Heights are mirrored in AdSlot's classes. */
export function pickAdUnit(format: AdFormat, availableWidth: number): AdUnit | null {
  if (availableWidth >= AD_UNITS.leaderboard.width) return AD_UNITS.leaderboard
  const unit = format === "box" ? AD_UNITS.rectangle : AD_UNITS.mobileBanner
  return availableWidth >= unit.width ? unit : null
}

/**
 * Adsterra's snippet reads one global `atOptions`, so two banners on a page would
 * overwrite each other. Each banner gets its own frame document instead.
 */
export function adFrameHtml({ key, width, height }: AdUnit): string {
  const options = JSON.stringify({ key, format: "iframe", height, width, params: {} })
  return `<!doctype html><html><head><style>body{margin:0;overflow:hidden}</style></head><body><script>atOptions=${options}</script><script data-cfasync="false" src="${SCRIPT_HOST}/22/${key}"></script></body></html>`
}

/** The native unit is a row of small cards. Its height depends on the ads, so NativeAd measures it. */
export function nativeFrameHtml(): string {
  const style = "body{margin:0;display:flow-root;background:#fff;font-family:system-ui,sans-serif}"
  return `<!doctype html><html><head><style>${style}</style></head><body><script async data-cfasync="false" src="${SCRIPT_HOST}/21/${NATIVE_KEY}"></script><div id="container-${NATIVE_KEY}"></div></body></html>`
}
