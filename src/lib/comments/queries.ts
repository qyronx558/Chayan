import type { PostType, Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { decodeCursor, encodeCursor, toCommentView, viewerIncludes, AUTHOR_FIELDS, type CommentView } from "./view"

const PAGE_SIZE = 10
const REPLIES_PAGE_SIZE = 5
const MAX_NESTED_DEPTH = 3
const MAX_RANKED_COMMENTS = 1000

export type SortKey = "top" | "newest" | "controversial"
export type ThreadFilter = "all" | "questions" | "announcements" | "answers"

export interface ThreadQuery {
  postType: PostType
  postId: string
  sort: SortKey
  filter: ThreadFilter
  search?: string
  cursor: string | null
  viewerId?: string
  isAdmin: boolean
}

export async function listReplies(parentId: string, cursor: string | null, viewerId?: string) {
  const { offset } = decodeCursor(cursor)
  const replies = await prisma.comment.findMany({
    where: { parentId, status: "APPROVED" },
    orderBy: [{ isBestAnswer: "desc" }, { createdAt: "asc" }],
    skip: offset,
    take: REPLIES_PAGE_SIZE + 1,
    include: viewerIncludes(viewerId),
  })
  const hasMore = replies.length > REPLIES_PAGE_SIZE
  return {
    comments: replies.slice(0, REPLIES_PAGE_SIZE).map((reply) => toCommentView(reply, viewerId)),
    nextCursor: hasMore ? encodeCursor({ offset: offset + REPLIES_PAGE_SIZE, parentId }) : null,
  }
}

export async function listThread(query: ThreadQuery) {
  const { postType, postId, viewerId } = query
  const [thread, pinned, orderedIds] = await Promise.all([
    prisma.discussionThread.findUnique({ where: { postType_postId: { postType, postId } } }),
    prisma.comment.findFirst({ where: { postType, postId, isPinned: true }, include: { user: { select: AUTHOR_FIELDS } } }),
    rankedCommentIds(topLevelWhere(query), query.sort),
  ])
  const following = Boolean(viewerId && thread && (await prisma.commentFollow.findUnique({ where: { threadId_userId: { threadId: thread.id, userId: viewerId } } })))
  const { offset } = decodeCursor(query.cursor)
  const pageIds = orderedIds.slice(offset, offset + PAGE_SIZE)
  return {
    comments: await commentsWithReplies(pageIds, viewerId),
    nextCursor: offset + PAGE_SIZE < orderedIds.length ? encodeCursor({ offset: offset + PAGE_SIZE }) : null,
    meta: {
      total: thread?.commentCount ?? 0,
      locked: thread?.locked ?? false,
      following,
      isAdmin: query.isAdmin,
      pinnedComment: pinned ? toCommentView(pinned, viewerId) : null,
    },
  }
}

const FILTER_WHERE: Record<ThreadFilter, Prisma.CommentWhereInput> = {
  all: {},
  questions: { kind: "QUESTION" },
  announcements: { isOfficial: true },
  answers: { OR: [{ kind: "ANSWER" }, { isBestAnswer: true }] },
}

function topLevelWhere({ postType, postId, filter, search }: ThreadQuery): Prisma.CommentWhereInput {
  return {
    postType,
    postId,
    parentId: null,
    status: "APPROVED",
    ...FILTER_WHERE[filter],
    ...(search ? { content: { contains: search, mode: "insensitive" } } : {}),
  }
}

async function rankedCommentIds(where: Prisma.CommentWhereInput, sort: SortKey): Promise<string[]> {
  if (sort === "controversial") {
    const rows = await prisma.comment.findMany({ where, select: { id: true, upvoteCount: true, replyCount: true }, orderBy: { createdAt: "desc" }, take: MAX_RANKED_COMMENTS })
    const heat = (row: { upvoteCount: number; replyCount: number }) => row.replyCount * Math.max(row.upvoteCount, 1)
    return rows.sort((a, b) => heat(b) - heat(a)).map((row) => row.id)
  }
  const orderBy: Prisma.CommentOrderByWithRelationInput[] = sort === "top" ? [{ upvoteCount: "desc" }, { createdAt: "desc" }] : [{ createdAt: "desc" }]
  const rows = await prisma.comment.findMany({ where, select: { id: true }, orderBy, take: MAX_RANKED_COMMENTS })
  return rows.map((row) => row.id)
}

async function commentsWithReplies(pageIds: string[], viewerId?: string): Promise<CommentView[]> {
  const comments = await prisma.comment.findMany({ where: { id: { in: pageIds } }, include: viewerIncludes(viewerId) })
  const byId = new Map(comments.map((comment) => [comment.id, comment]))
  const ordered = pageIds.flatMap((id) => byId.get(id) ?? [])
  const repliesByParent = await nestedReplies(ordered.map((comment) => comment.id), viewerId, 0)
  return ordered.map((comment) => {
    const replies = repliesByParent.get(comment.id) ?? []
    return { ...toCommentView(comment, viewerId), replies, visibleReplyCount: replies.filter((reply) => reply.parentId === comment.id).length }
  })
}

async function nestedReplies(parentIds: string[], viewerId: string | undefined, depth: number): Promise<Map<string, CommentView[]>> {
  if (depth >= MAX_NESTED_DEPTH || parentIds.length === 0) return new Map()
  const replies = await prisma.comment.findMany({
    where: { parentId: { in: parentIds }, status: "APPROVED" },
    orderBy: [{ isBestAnswer: "desc" }, { createdAt: "asc" }],
    include: viewerIncludes(viewerId),
  })
  const byParent = new Map<string, CommentView[]>()
  for (const reply of replies) {
    if (!reply.parentId) continue
    byParent.set(reply.parentId, [...(byParent.get(reply.parentId) ?? []), toCommentView(reply, viewerId)])
  }
  const deeper = await nestedReplies(replies.map((reply) => reply.id), viewerId, depth + 1)
  for (const [parentId, children] of deeper) byParent.set(parentId, [...(byParent.get(parentId) ?? []), ...children])
  return byParent
}
