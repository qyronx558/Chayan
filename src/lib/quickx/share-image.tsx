import { ImageResponse } from "next/og"
import { QUICKX } from "./brand"

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const

const PAPER = "#f8f5ef"
const INK = "#0d0d12"
const GREEN = "#0b6b34"
const MAX_TITLE_LENGTH = 120
const LONG_TITLE_LENGTH = 70

/** The picture shown when a page is shared: the title in ink on paper, with the wordmark. */
export function shareImage({ title, topic }: { title: string; topic?: string }): ImageResponse {
  const shownTitle = title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH).trimEnd()}…` : title
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: 64, background: PAPER, color: INK }}>
        <div style={{ display: "flex", flexDirection: "column", borderTop: `10px solid ${INK}`, paddingTop: 32 }}>
          {topic && <div style={{ marginBottom: 16, color: GREEN, fontSize: 32 }}>{topic}</div>}
          <div style={{ fontSize: title.length > LONG_TITLE_LENGTH ? 60 : 76, fontWeight: 700, letterSpacing: -2, lineHeight: 1.08 }}>{shownTitle}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", fontSize: 48, fontWeight: 700, letterSpacing: -1 }}>
          {QUICKX.name.slice(0, -1)}
          <div style={{ display: "flex", marginLeft: 6, padding: "0 10px", background: GREEN, color: PAPER }}>{QUICKX.name.slice(-1)}</div>
        </div>
      </div>
    ),
    SHARE_IMAGE_SIZE
  )
}
