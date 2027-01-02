import { NextRequest, NextResponse } from "next/server"
import { revalidatePublicContent } from "@/lib/cache"
import { toErrorResponse } from "@/lib/errors"
import { requireSuperAdmin } from "@/lib/location-api"
import { deleteTopic, updateTopic } from "@/lib/quickx/topic-admin"
import { blogTopicSchema } from "@/lib/validations"

const MANAGE_TOPICS = "Only super admins can manage blog topics"

interface TopicContext {
  params: Promise<{ id: string }>
}

export async function PUT(request: NextRequest, { params }: TopicContext) {
  try {
    const access = await requireSuperAdmin(MANAGE_TOPICS)
    if (!access.ok) return access.response
    const validation = blogTopicSchema.safeParse(await request.json())
    if (!validation.success) return NextResponse.json({ success: false, error: validation.error.issues[0].message }, { status: 400 })
    const topic = await updateTopic((await params).id, validation.data)
    revalidatePublicContent("blog")
    return NextResponse.json({ success: true, data: topic })
  } catch (error) {
    return toErrorResponse(error, "Failed to update the topic")
  }
}

export async function DELETE(_request: NextRequest, { params }: TopicContext) {
  try {
    const access = await requireSuperAdmin(MANAGE_TOPICS)
    if (!access.ok) return access.response
    await deleteTopic((await params).id)
    revalidatePublicContent("blog")
    return NextResponse.json({ success: true, data: null })
  } catch (error) {
    return toErrorResponse(error, "Failed to delete the topic")
  }
}
