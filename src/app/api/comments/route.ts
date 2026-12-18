import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { isAdmin } from "@/lib/roles"
import { discussionCommentSchema } from "@/lib/validations"
import { checkRateLimit, recordCommentPosted, moderateContent, verifyCaptcha } from "@/lib/discussion"
import { toErrorResponse } from "@/lib/errors"
import { listReplies, listThread, type SortKey, type ThreadFilter } from "@/lib/comments/queries"
import { notifyCommentPosted } from "@/lib/comments/notify"
import { AUTHOR_FIELDS, toCommentView } from "@/lib/comments/view"
import type { PostType } from "@prisma/client"
import type { z } from "zod"

const SORTS: readonly SortKey[] = ["top", "newest", "controversial"]
const FILTERS: readonly ThreadFilter[] = ["all", "questions", "announcements", "answers"]

function oneOf<T extends string>(allowed: readonly T[], value: string | null, fallback: T): T {
  return allowed.find((option) => option === value) ?? fallback
}

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams
    const postType = params.get("postType")
    const postId = params.get("postId")
    if (!postType || !postId) {
      return NextResponse.json({ success: false, error: "postType and postId are required" }, { status: 400 })
    }
    const session = await auth()
    const viewerId = session?.user?.id
    const parentId = params.get("parentId")
    if (parentId) {
      return NextResponse.json({ success: true, data: await listReplies(parentId, params.get("cursor"), viewerId) })
    }
    const data = await listThread({
      postType: postType as PostType,
      postId,
      sort: oneOf(SORTS, params.get("sort"), "newest"),
      filter: oneOf(FILTERS, params.get("filter"), "all"),
      search: params.get("q")?.trim() || undefined,
      cursor: params.get("cursor"),
      viewerId,
      isAdmin: isAdmin(session?.user?.role),
    })
    return NextResponse.json({ success: true, data })
  } catch (error) {
    return toErrorResponse(error, "Failed to load discussion")
  }
}

type NewComment = z.infer<typeof discussionCommentSchema>

interface Author {
  id: string
  name: string | null | undefined
  isAdmin: boolean
}

function rejection(status: number, error: string, extra: { code?: string; headers?: HeadersInit } = {}) {
  return NextResponse.json({ success: false, error, ...(extra.code ? { code: extra.code } : {}) }, { status, headers: extra.headers })
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return rejection(401, "Please sign in to join the discussion")
    const parsed = discussionCommentSchema.safeParse(await request.json())
    if (!parsed.success) return rejection(400, parsed.error.issues[0].message)
    const author: Author = { id: session.user.id, name: session.user.name, isAdmin: isAdmin(session.user.role) }
    const input = parsed.data
    const throttled = postingThrottle(author.id, input)
    if (throttled) return throttled
    const created = await createComment(author, input)
    if (created instanceof NextResponse) return created
    recordCommentPosted(author.id)
    await notifyCommentPosted({ ...input, threadId: created.threadId, authorId: author.id, authorName: author.name, parentAuthorId: created.parentAuthorId })
    const data = { ...toCommentView(created.comment, author.id), pendingReview: created.comment.status === "PENDING_REVIEW" }
    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    return toErrorResponse(error, "Failed to post comment")
  }
}

function postingThrottle(userId: string, { captchaToken, captchaAnswer }: NewComment): NextResponse | null {
  const rate = checkRateLimit(userId)
  if (!rate.allowed) {
    return rejection(429, `Please wait ${rate.retryAfterSeconds}s before commenting again`, { code: "RATE_LIMITED", headers: { "Retry-After": String(rate.retryAfterSeconds) } })
  }
  const solvedCaptcha = Boolean(captchaToken && captchaAnswer && verifyCaptcha(captchaToken, captchaAnswer))
  if (rate.requiresCaptcha && !solvedCaptcha) return rejection(403, "CAPTCHA verification failed", { code: "CAPTCHA_REQUIRED" })
  return null
}

async function createComment(author: Author, input: NewComment) {
  const { postType, postId, parentId } = input
  const thread = await prisma.discussionThread.upsert({ where: { postType_postId: { postType, postId } }, create: { postType, postId }, update: {} })
  if (thread.locked && !author.isAdmin) return rejection(403, "This discussion has been locked by moderators", { code: "LOCKED" })
  const parent = parentId ? await prisma.comment.findUnique({ where: { id: parentId } }) : null
  if (parentId && (!parent || parent.postId !== postId || parent.postType !== postType)) return rejection(400, "Invalid parent comment")
  const flags = moderateContent(input.content)
  const comment = await prisma.comment.create({
    data: {
      content: input.content,
      imageUrl: input.imageUrl || null,
      userId: author.id,
      postType,
      postId,
      parentId: parentId || null,
      kind: parentId ? "ANSWER" : input.kind,
      status: flags.length > 0 && !author.isAdmin ? "PENDING_REVIEW" : "APPROVED",
      flaggedReasons: flags,
    },
    include: { user: { select: AUTHOR_FIELDS } },
  })
  await Promise.all([
    prisma.discussionThread.update({ where: { id: thread.id }, data: { commentCount: { increment: 1 } } }),
    parentId ? prisma.comment.update({ where: { id: parentId }, data: { replyCount: { increment: 1 } } }) : null,
  ])
  return { comment, threadId: thread.id, parentAuthorId: parent?.userId ?? null }
}
