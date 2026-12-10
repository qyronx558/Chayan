import { prisma } from "@/lib/prisma"
import { publicApiResponse } from "@/lib/cache"
import { toErrorResponse } from "@/lib/errors"

export async function GET() {
  try {
    const categories = await prisma.blogCategory.findMany({
      orderBy: { name: "asc" },
    })

    return publicApiResponse({ success: true, data: categories }, "blog")
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch blog categories")
  }
}
