import { NextRequest, NextResponse } from "next/server"
import { revalidateArticlePages } from "@/lib/cache"
import { toErrorResponse } from "@/lib/errors"
import { requireSuperAdmin } from "@/lib/location-api"
import { deleteTerm, updateTerm } from "@/lib/quickx/term-admin"
import { blogTermSchema } from "@/lib/validations"

const MANAGE_TERMS = "Only super admins can manage blog links"

interface TermContext {
  params: Promise<{ id: string }>
}

export async function PUT(request: NextRequest, { params }: TermContext) {
  try {
    const access = await requireSuperAdmin(MANAGE_TERMS)
    if (!access.ok) return access.response
    const validation = blogTermSchema.safeParse(await request.json())
    if (!validation.success) return NextResponse.json({ success: false, error: validation.error.issues[0].message }, { status: 400 })
    const term = await updateTerm((await params).id, validation.data)
    revalidateArticlePages()
    return NextResponse.json({ success: true, data: term })
  } catch (error) {
    return toErrorResponse(error, "Failed to update the blog link")
  }
}

export async function DELETE(_request: NextRequest, { params }: TermContext) {
  try {
    const access = await requireSuperAdmin(MANAGE_TERMS)
    if (!access.ok) return access.response
    await deleteTerm((await params).id)
    revalidateArticlePages()
    return NextResponse.json({ success: true, data: null })
  } catch (error) {
    return toErrorResponse(error, "Failed to delete the blog link")
  }
}
