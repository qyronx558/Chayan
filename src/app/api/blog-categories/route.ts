import { NextRequest, NextResponse } from "next/server"
import { publicApiResponse, revalidatePublicContent } from "@/lib/cache"
import { toErrorResponse } from "@/lib/errors"
import { requireSuperAdmin } from "@/lib/location-api"
import { createTopic, listTopics } from "@/lib/quickx/topic-admin"
import { blogTopicSchema } from "@/lib/validations"

const MANAGE_TOPICS = "Only super admins can manage blog topics"

/** `?names=path` names a subtopic together with its main topic, for dropdown lists. */
export async function GET(request?: NextRequest) {
  try {
    const topics = await listTopics()
    const hasPathNames = request?.nextUrl.searchParams.get("names") === "path"
    const data = hasPathNames ? topics.map((topic) => ({ ...topic, name: topic.path })) : topics
    return publicApiResponse({ success: true, data }, "blog")
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch blog topics")
  }
}

export async function POST(request: NextRequest) {
  try {
    const access = await requireSuperAdmin(MANAGE_TOPICS)
    if (!access.ok) return access.response
    const validation = blogTopicSchema.safeParse(await request.json())
    if (!validation.success) return NextResponse.json({ success: false, error: validation.error.issues[0].message }, { status: 400 })
    const topic = await createTopic(validation.data)
    revalidatePublicContent("blog")
    return NextResponse.json({ success: true, data: topic }, { status: 201 })
  } catch (error) {
    return toErrorResponse(error, "Failed to create the topic")
  }
}
