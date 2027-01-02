import { NextRequest, NextResponse } from "next/server"
import { revalidateArticlePages } from "@/lib/cache"
import { toErrorResponse } from "@/lib/errors"
import { requireSuperAdmin } from "@/lib/location-api"
import { createTerm, listTerms } from "@/lib/quickx/term-admin"
import { blogTermSchema } from "@/lib/validations"

const MANAGE_TERMS = "Only super admins can manage blog links"

export async function GET() {
  try {
    const access = await requireSuperAdmin(MANAGE_TERMS)
    if (!access.ok) return access.response
    return NextResponse.json({ success: true, data: await listTerms() })
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch the blog links")
  }
}

export async function POST(request: NextRequest) {
  try {
    const access = await requireSuperAdmin(MANAGE_TERMS)
    if (!access.ok) return access.response
    const validation = blogTermSchema.safeParse(await request.json())
    if (!validation.success) return NextResponse.json({ success: false, error: validation.error.issues[0].message }, { status: 400 })
    const term = await createTerm(validation.data)
    revalidateArticlePages()
    return NextResponse.json({ success: true, data: term }, { status: 201 })
  } catch (error) {
    return toErrorResponse(error, "Failed to add the blog link")
  }
}
