import { beforeEach, describe, expect, it, vi } from "vitest"

const { redirects, transaction, revalidatePublicContent } = vi.hoisted(() => ({
  redirects: { upsert: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  transaction: vi.fn(),
  revalidatePublicContent: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({ prisma: { seoRedirect: redirects, $transaction: transaction } }))
vi.mock("@/lib/cache", () => ({ DETAIL_ROUTE: { result: "/result" }, revalidatePublicContent }))

import { redirectRenamedPost } from "@/lib/seo/renamed"

beforeEach(() => vi.clearAllMocks())

describe("redirectRenamedPost", () => {
  it("does nothing when the address did not change", async () => {
    await redirectRenamedPost("result", "same", "same")
    expect(transaction).not.toHaveBeenCalled()
  })

  it("sends the old address to the new one without chains or loops", async () => {
    await redirectRenamedPost("result", "old", "new")
    expect(redirects.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { fromPath: "/result/old" }, create: expect.objectContaining({ toPath: "/result/new" }) }))
    expect(redirects.updateMany).toHaveBeenCalledWith({ where: { toPath: "/result/old", active: true }, data: { toPath: "/result/new" } })
    expect(redirects.deleteMany).toHaveBeenCalledWith({ where: { fromPath: "/result/new" } })
    expect(revalidatePublicContent).toHaveBeenCalledWith("result", "old")
  })

  it("never fails the edit when the redirect cannot be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    transaction.mockRejectedValue(new Error("db down"))
    await expect(redirectRenamedPost("result", "old", "new")).resolves.toBeUndefined()
  })
})
