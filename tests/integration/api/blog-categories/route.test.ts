import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, prismaMock } = vi.hoisted(() => ({
  auth: vi.fn(),
  prismaMock: {
    blogCategory: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  },
}))
vi.mock("@/lib/auth", () => ({ auth }))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

import { DELETE, PUT } from "@/app/api/blog-categories/[id]/route"
import { GET, POST } from "@/app/api/blog-categories/route"

const { blogCategory } = prismaMock
const ADDRESS = "http://localhost/api/blog-categories"
const context = { params: Promise.resolve({ id: "ai" }) }
const input = { name: "AI Tools", slug: "ai-tools", parentId: "ai" }

const request = (method: string, body: unknown = input) => new NextRequest(ADDRESS, { method, body: JSON.stringify(body) })
const signIn = (role: string) => auth.mockResolvedValue({ user: { id: "u1", role } })

beforeEach(() => {
  vi.resetAllMocks()
  signIn("SUPER_ADMIN")
  blogCategory.count.mockResolvedValue(0)
})

describe("who may change topics", () => {
  it.each([
    [null, 401],
    ["USER", 403],
    ["ADMIN", 403],
  ])("refuses %s", async (role, status) => {
    if (role) signIn(role)
    else auth.mockResolvedValue(null)
    const responses = [await POST(request("POST")), await PUT(request("PUT"), context), await DELETE(new NextRequest(ADDRESS, { method: "DELETE" }), context)]
    expect(responses.map((response) => response.status)).toEqual([status, status, status])
    for (const write of [blogCategory.create, blogCategory.update, blogCategory.delete]) expect(write).not.toHaveBeenCalled()
  })
})

describe("two levels", () => {
  it("adds a subtopic below a main topic", async () => {
    blogCategory.findUnique.mockResolvedValue({ parentId: null })
    expect((await POST(request("POST"))).status).toBe(201)
    expect(blogCategory.create).toHaveBeenCalledWith({ data: input })
  })

  it("does not put a topic below a subtopic, a missing topic or itself", async () => {
    blogCategory.findUnique.mockResolvedValueOnce({ parentId: "root" }).mockResolvedValueOnce(null).mockResolvedValueOnce({ parentId: null })
    const responses = [await POST(request("POST")), await POST(request("POST")), await PUT(request("PUT"), context)]
    expect(responses.map(({ status }) => status)).toEqual([400, 400, 400])
  })

  it("keeps a topic that has subtopics at the top", async () => {
    blogCategory.findUnique.mockResolvedValue({ parentId: null })
    blogCategory.count.mockResolvedValue(2)
    expect((await PUT(request("PUT", { ...input, parentId: "jobs" }), context)).status).toBe(409)
  })
})

it("does not change the address of a topic", async () => {
  await PUT(request("PUT", { name: "New name", slug: "new-name" }), context)
  expect(blogCategory.update.mock.calls[0][0].data).toEqual({ name: "New name", description: undefined, parentId: null })
})

describe("deleting", () => {
  const remove = () => DELETE(new NextRequest(ADDRESS, { method: "DELETE" }), context)

  it.each([
    [{ posts: 1, children: 0 }, 409],
    [{ posts: 0, children: 1 }, 409],
    [{ posts: 0, children: 0 }, 200],
  ])("with %j answers %s", async (_count, status) => {
    blogCategory.findUnique.mockResolvedValue({ _count })
    expect((await remove()).status).toBe(status)
    expect(blogCategory.delete).toHaveBeenCalledTimes(status === 200 ? 1 : 0)
  })
})

it("can name a subtopic together with its main topic", async () => {
  blogCategory.findMany.mockResolvedValue([
    { id: "2", name: "Tools", parent: { name: "AI" } },
    { id: "1", name: "AI", parent: null },
  ])
  const names = async (query: string) => (await (await GET(new NextRequest(ADDRESS + query))).json()).data.map(({ name }: { name: string }) => name)
  expect(await names("?names=path")).toEqual(["AI", "AI / Tools"])
  expect(await names("")).toEqual(["AI", "Tools"])
})
