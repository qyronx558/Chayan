import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, prismaMock } = vi.hoisted(() => ({
  auth: vi.fn(),
  prismaMock: {
    comment: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    discussionThread: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
    commentFollow: { findUnique: vi.fn(), findMany: vi.fn() },
    userNotification: { createMany: vi.fn() },
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import { GET, POST } from "@/app/api/comments/route"

const NOW = new Date("2026-12-18T10:00:00Z")
const author = { id: "author", name: "Asha", image: null, helpfulCount: 2 }

function comment(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    content: `text ${id}`,
    imageUrl: null,
    kind: "COMMENT",
    status: "APPROVED",
    isPinned: false,
    isOfficial: false,
    isBestAnswer: false,
    upvoteCount: 0,
    replyCount: 0,
    editedAt: null,
    createdAt: NOW,
    flaggedReasons: [],
    parentId: null,
    userId: author.id,
    user: author,
    upvotes: [],
    ...extra,
  }
}

const get = (query: string) => GET(new NextRequest(`https://chayanjobs.test/api/comments?${query}`))
const post = (body: unknown) =>
  POST(new NextRequest("https://chayanjobs.test/api/comments", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }))

const cursorOf = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue(null)
  prismaMock.discussionThread.findUnique.mockResolvedValue({ id: "t1", commentCount: 7, locked: false })
  prismaMock.comment.findFirst.mockResolvedValue(null)
  prismaMock.comment.findMany.mockResolvedValue([])
  prismaMock.commentFollow.findMany.mockResolvedValue([])
})

describe("GET /api/comments", () => {
  it("requires postType and postId", async () => {
    const res = await get("postType=JOB")
    expect(res.status).toBe(400)
  })

  it("pages a parent's replies with a cursor", async () => {
    const replies = Array.from({ length: 6 }, (_, i) => comment(`r${i}`, { parentId: "p1" }))
    prismaMock.comment.findMany.mockResolvedValueOnce(replies)

    const body = await (await get(`postType=JOB&postId=j1&parentId=p1&cursor=${cursorOf({ offset: 5 })}`)).json()

    expect(prismaMock.comment.findMany.mock.calls[0][0]).toMatchObject({ where: { parentId: "p1", status: "APPROVED" }, skip: 5, take: 6 })
    expect(body.data.comments.map((c: { id: string }) => c.id)).toEqual(["r0", "r1", "r2", "r3", "r4"])
    expect(JSON.parse(Buffer.from(body.data.nextCursor, "base64url").toString())).toEqual({ offset: 10, parentId: "p1" })
  })

  it("returns ranked top-level comments with nested replies and thread meta", async () => {
    prismaMock.comment.findMany
      .mockResolvedValueOnce([{ id: "c2" }, { id: "c1" }])
      .mockResolvedValueOnce([comment("c1"), comment("c2")])
      .mockResolvedValueOnce([comment("r1", { parentId: "c2" })])
      .mockResolvedValueOnce([comment("r2", { parentId: "r1" })])
      .mockResolvedValueOnce([])

    const body = await (await get("postType=JOB&postId=j1&sort=top&filter=questions&q=exam")).json()

    const rankQuery = prismaMock.comment.findMany.mock.calls[0][0]
    expect(rankQuery.where).toMatchObject({ postId: "j1", parentId: null, status: "APPROVED", kind: "QUESTION", content: { contains: "exam", mode: "insensitive" } })
    expect(rankQuery.orderBy).toEqual([{ upvoteCount: "desc" }, { createdAt: "desc" }])
    expect(body.data.comments.map((c: { id: string }) => c.id)).toEqual(["c2", "c1"])
    expect(body.data.comments[0].replies.map((r: { id: string }) => r.id)).toEqual(["r1"])
    expect(body.data.comments[0].visibleReplyCount).toBe(1)
    expect(body.data.nextCursor).toBeNull()
    expect(body.data.meta).toMatchObject({ total: 7, locked: false, following: false, isAdmin: false, pinnedComment: null })
  })

  it("orders controversial comments by replies times upvotes", async () => {
    prismaMock.comment.findMany
      .mockResolvedValueOnce([
        { id: "calm", upvoteCount: 9, replyCount: 0 },
        { id: "hot", upvoteCount: 3, replyCount: 4 },
        { id: "warm", upvoteCount: 0, replyCount: 2 },
      ])
      .mockResolvedValueOnce([comment("calm"), comment("hot"), comment("warm")])
      .mockResolvedValueOnce([])

    const body = await (await get("postType=JOB&postId=j1&sort=controversial")).json()

    expect(body.data.comments.map((c: { id: string }) => c.id)).toEqual(["hot", "warm", "calm"])
  })

  it("marks the viewer's own, upvoted and still-editable comments", async () => {
    auth.mockResolvedValue({ user: { id: "author", role: "USER" } })
    prismaMock.commentFollow.findUnique.mockResolvedValue({ id: "f1" })
    prismaMock.comment.findMany
      .mockResolvedValueOnce([{ id: "c1" }])
      .mockResolvedValueOnce([comment("c1", { createdAt: new Date(), upvotes: [{ id: "u" }] })])
      .mockResolvedValueOnce([])

    const body = await (await get("postType=JOB&postId=j1")).json()

    expect(body.data.comments[0]).toMatchObject({ isOwn: true, hasUpvoted: true, canEdit: true })
    expect(body.data.meta.following).toBe(true)
  })
})

describe("POST /api/comments", () => {
  const valid = { content: "When is the exam date?", postType: "JOB", postId: "j1", kind: "QUESTION", path: "/apply/ssc" }

  beforeEach(() => {
    auth.mockResolvedValue({ user: { id: `poster-${Math.random()}`, role: "USER", name: "Ravi" } })
    prismaMock.discussionThread.upsert.mockResolvedValue({ id: "t1", locked: false })
    prismaMock.comment.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => comment("new", { ...data, user: author }))
  })

  it("asks anonymous visitors to sign in", async () => {
    auth.mockResolvedValue(null)
    expect((await post(valid)).status).toBe(401)
  })

  it("refuses new comments on a locked thread", async () => {
    prismaMock.discussionThread.upsert.mockResolvedValue({ id: "t1", locked: true })
    const res = await post(valid)
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe("LOCKED")
  })

  it("rejects a parent from another post", async () => {
    prismaMock.comment.findUnique.mockResolvedValue({ id: "p1", postId: "other", postType: "JOB", userId: "x" })
    expect((await post({ ...valid, parentId: "p1" })).status).toBe(400)
  })

  it("creates a reply, bumps counters and notifies the parent author and mentioned users", async () => {
    prismaMock.comment.findUnique.mockResolvedValue({ id: "p1", postId: "j1", postType: "JOB", userId: "parent-author" })
    prismaMock.comment.findMany.mockResolvedValue([{ user: { id: "meera", name: "Meera" } }])

    const res = await post({ ...valid, parentId: "p1", content: "Thanks for the link @Meera" })

    expect(res.status).toBe(201)
    expect(prismaMock.comment.create.mock.calls[0][0].data).toMatchObject({ parentId: "p1", kind: "ANSWER", status: "APPROVED" })
    expect(prismaMock.discussionThread.update).toHaveBeenCalledWith({ where: { id: "t1" }, data: { commentCount: { increment: 1 } } })
    expect(prismaMock.comment.update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { replyCount: { increment: 1 } } })
    const notified = prismaMock.userNotification.createMany.mock.calls[0][0].data
    expect(notified.map((n: { userId: string }) => n.userId)).toEqual(["parent-author", "meera"])
    expect(notified[0]).toMatchObject({ title: "Ravi replied to your comment", slug: "/apply/ssc" })
    expect(prismaMock.commentFollow.findMany).not.toHaveBeenCalled()
  })

  it("notifies thread followers about a new top-level comment, except those already mentioned", async () => {
    prismaMock.comment.findMany.mockResolvedValue([{ user: { id: "meera", name: "Meera" } }])
    prismaMock.commentFollow.findMany.mockResolvedValue([{ userId: "meera" }, { userId: "follower" }])

    await post({ ...valid, content: "Ping about this @Meera" })

    const batches = prismaMock.userNotification.createMany.mock.calls.map((call) => call[0].data.map((n: { userId: string }) => n.userId))
    expect(batches).toEqual([["meera"], ["follower"]])
    expect(prismaMock.userNotification.createMany.mock.calls[1][0].data[0].title).toBe("Ravi commented on a post you follow")
  })

  it("holds flagged content from non-admins for review", async () => {
    const res = await post({ ...valid, content: "Call me on 9876543210 for coaching" })
    expect(prismaMock.comment.create.mock.calls[0][0].data.status).toBe("PENDING_REVIEW")
    expect((await res.json()).data.pendingReview).toBe(true)
  })
})
