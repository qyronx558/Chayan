import type { Comment } from "@prisma/client"
import { EDIT_WINDOW_MS } from "@/lib/discussion"

export const AUTHOR_FIELDS = { id: true, name: true, image: true, helpfulCount: true } as const

export type CommentWithAuthor = Comment & {
  user: { id: string; name: string | null; image: string | null; helpfulCount: number }
  upvotes?: { id: string }[]
}

export interface CommentView {
  id: string
  content: string
  imageUrl: string | null
  kind: Comment["kind"]
  status: Comment["status"]
  isPinned: boolean
  isOfficial: boolean
  isBestAnswer: boolean
  upvoteCount: number
  replyCount: number
  editedAt: Date | null
  createdAt: Date
  flaggedReasons: string[]
  parentId: string | null
  user: { id: string; name: string; image: string | null; helpfulCount: number }
  hasUpvoted: boolean
  isOwn: boolean
  canEdit: boolean
  replies: CommentView[]
  visibleReplyCount: number
}

export function viewerIncludes(viewerId: string | undefined) {
  return {
    user: { select: AUTHOR_FIELDS },
    upvotes: viewerId ? { where: { userId: viewerId }, select: { id: true } } : false,
  } as const
}

export function toCommentView(comment: CommentWithAuthor, viewerId?: string): CommentView {
  const isOwn = Boolean(viewerId && comment.userId === viewerId)
  return {
    id: comment.id,
    content: comment.content,
    imageUrl: comment.imageUrl,
    kind: comment.kind,
    status: comment.status,
    isPinned: comment.isPinned,
    isOfficial: comment.isOfficial,
    isBestAnswer: comment.isBestAnswer,
    upvoteCount: comment.upvoteCount,
    replyCount: comment.replyCount,
    editedAt: comment.editedAt,
    createdAt: comment.createdAt,
    flaggedReasons: comment.flaggedReasons,
    parentId: comment.parentId ?? null,
    user: { ...comment.user, name: comment.user.name || "Anonymous" },
    hasUpvoted: (comment.upvotes?.length ?? 0) > 0,
    isOwn,
    canEdit: isOwn && !comment.editedAt && Date.now() - new Date(comment.createdAt).getTime() <= EDIT_WINDOW_MS,
    replies: [],
    visibleReplyCount: 0,
  }
}

interface PageCursor {
  offset: number
  parentId?: string
}

export function decodeCursor(cursor: string | null): PageCursor {
  if (!cursor) return { offset: 0 }
  const text = Buffer.from(cursor, "base64url").toString("utf8")
  try {
    const parsed = JSON.parse(text) as Partial<PageCursor> | number
    return typeof parsed === "number" ? { offset: parsed } : { ...parsed, offset: parsed.offset || 0 }
  } catch {
    return { offset: Number(text) || 0 }
  }
}

export function encodeCursor(cursor: PageCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url")
}
