import type { BannerUnit, NativeUnit } from "./settings"

/**
 * Adsterra's snippet reads one global `atOptions`, so two banners on a page would
 * overwrite each other. Each banner gets its own frame document instead.
 */
export function bannerFrameHtml({ key, src, width, height }: BannerUnit): string {
  const options = JSON.stringify({ key, format: "iframe", height, width, params: {} })
  return `<!doctype html><html><head><style>body{margin:0;overflow:hidden}</style></head><body><script>atOptions=${options}</script><script data-cfasync="false" src="${src}"></script></body></html>`
}

/** A native unit's height depends on the ads it gets, so NativeFrame measures it. */
export function nativeFrameHtml({ key, src }: NativeUnit): string {
  const style = "body{margin:0;display:flow-root;background:#fff;font-family:system-ui,sans-serif}"
  return `<!doctype html><html><head><style>${style}</style></head><body><script async data-cfasync="false" src="${src}"></script><div id="container-${key}"></div></body></html>`
}
