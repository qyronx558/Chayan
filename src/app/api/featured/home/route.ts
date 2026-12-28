import { publicApiResponse } from "@/lib/cache"
import { toErrorResponse } from "@/lib/errors"
import { findHomeFeatured } from "@/lib/featured-home"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    return publicApiResponse({ success: true, data: await findHomeFeatured() }, "gov")
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch featured items")
  }
}
