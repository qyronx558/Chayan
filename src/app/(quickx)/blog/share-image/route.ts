import { QUICKX } from "@/lib/quickx/brand"
import { shareImage } from "@/lib/quickx/share-image"

export const dynamic = "force-static"

export function GET() {
  return shareImage({ title: QUICKX.tagline })
}
