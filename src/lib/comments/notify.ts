import type { PostType } from "@prisma/client"
import { prisma } from "@/lib/prisma"

const PREVIEW_LENGTH = 140
const MENTION = /@([\w\s.-]{2,40})@?(?=\s|$)/g

export interface PostedComment {
  threadId: string
  postType: PostType
  postId: string
  content: string
  path?: string
  authorId: string
  authorName: string | null | undefined
  parentAuthorId: string | null
}

export async function notifyCommentPosted(posted: PostedComment): Promise<void> {
  const name = posted.authorName || "Someone"
  const title = posted.parentAuthorId ? `${name} replied to your comment` : `${name} commented on a post you follow`
  const mentioned = await mentionedParticipantIds(posted)
  const direct = [...(posted.parentAuthorId && posted.parentAuthorId !== posted.authorId ? [posted.parentAuthorId] : []), ...mentioned]
  await sendNotifications(direct, title, posted)
  if (posted.parentAuthorId) return
  const followers = await prisma.commentFollow.findMany({ where: { threadId: posted.threadId, userId: { not: posted.authorId } }, select: { userId: true } })
  await sendNotifications(followers.map((follower) => follower.userId).filter((id) => !mentioned.includes(id)), title, posted)
}

async function mentionedParticipantIds({ content, postType, postId, authorId }: PostedComment): Promise<string[]> {
  const mentions = [...content.matchAll(MENTION)].map((match) => match[1].trim().toLowerCase())
  if (mentions.length === 0) return []
  const participants = await prisma.comment.findMany({
    where: { postType, postId, userId: { not: authorId } },
    select: { user: { select: { id: true, name: true } } },
    distinct: ["userId"],
  })
  return participants
    .filter(({ user }) => {
      const name = (user.name || "").toLowerCase()
      return name !== "" && user.id !== authorId && mentions.some((mention) => mention === name || name.includes(mention))
    })
    .map(({ user }) => user.id)
}

async function sendNotifications(userIds: string[], title: string, { content, path }: PostedComment): Promise<void> {
  if (userIds.length === 0) return
  await prisma.userNotification.createMany({
    data: userIds.map((userId) => ({ userId, type: "GENERAL" as const, title, message: content.slice(0, PREVIEW_LENGTH), slug: path || "/" })),
  })
}
