import type { Session } from "next-auth"
import { describe, expect, it, vi } from "vitest"
import { withConnectorSession } from "@/lib/mcp/actor"
import { runAsConnector } from "@/lib/mcp/run-as"

const sessionOf = (id: string) => ({ user: { id, role: "SUPER_ADMIN" }, expires: "" }) as unknown as Session
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe("auth inside and outside a Claude request", () => {
  it("asks the real auth outside a Claude request", async () => {
    const real = vi.fn(async () => null)
    const auth = withConnectorSession(real)
    expect(await auth()).toBeNull()
    expect(real).toHaveBeenCalledOnce()
  })

  it("answers with the verified session inside one", async () => {
    const real = vi.fn(async () => null as Session | null)
    const auth = withConnectorSession(real)
    const session = await runAsConnector(sessionOf("a"), () => auth())
    expect(session?.user.id).toBe("a")
    expect(real).not.toHaveBeenCalled()
  })

  it("leaves the middleware form alone, even inside one", async () => {
    const real = vi.fn((handler: () => string) => handler)
    const auth = withConnectorSession(real)
    const handler = () => "page"
    expect(await runAsConnector(sessionOf("a"), () => auth(handler))).toBe(handler)
  })

  it("never mixes up requests that run at the same time", async () => {
    const auth = withConnectorSession(async () => null as Session | null)
    const seenBy = (id: string, ms: number) =>
      runAsConnector(sessionOf(id), async () => {
        await pause(ms)
        return (await auth())?.user.id
      })
    const outside = pause(5).then(() => auth())
    expect(await Promise.all([seenBy("a", 10), seenBy("b", 1), outside])).toEqual(["a", "b", null])
  })
})
