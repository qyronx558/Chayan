import { beforeEach, describe, expect, it, vi } from "vitest"

const { after } = vi.hoisted(() => ({ after: vi.fn() }))
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

type Task = () => Promise<void>
let tasks: Task[]
let github: ReturnType<typeof vi.fn>
let revalidatePublicContent: typeof import("@/lib/cache").revalidatePublicContent

const sendResponse = async () => {
  for (const task of tasks.splice(0)) await task()
}

beforeEach(async () => {
  vi.resetModules()
  tasks = []
  after.mockReset().mockImplementation((task: Task) => void tasks.push(task))
  github = vi.fn().mockImplementation(async () => new Response(null, { status: 204 }))
  vi.stubGlobal("fetch", github)
  vi.stubEnv("SEMANTIC_INDEX_GITHUB_TOKEN", "secret-token")
  vi.stubEnv("SEMANTIC_INDEX_GITHUB_REPO", "")
  ;({ revalidatePublicContent } = await import("@/lib/cache"))
})

describe("search index refresh", () => {
  it("starts the index workflow once the response is sent", async () => {
    revalidatePublicContent("job", "ssc-cgl")
    expect(github).not.toHaveBeenCalled()
    await sendResponse()
    const [url, request] = github.mock.calls[0]
    expect(url).toBe("https://api.github.com/repos/qyronx558/chayanjobs-semantic/actions/workflows/index.yml/dispatches")
    expect(request.headers.authorization).toBe("Bearer secret-token")
    expect(JSON.parse(request.body)).toEqual({ ref: "main", inputs: {} })
  })

  it("starts one run for a batch of posts", async () => {
    for (let i = 0; i < 50; i++) revalidatePublicContent("result", `post-${i}`)
    await sendResponse()
    expect(github).toHaveBeenCalledTimes(1)
  })

  it("starts another run for a post published later", async () => {
    revalidatePublicContent("job", "first")
    await sendResponse()
    revalidatePublicContent("job", "second")
    await sendResponse()
    expect(github).toHaveBeenCalledTimes(2)
  })

  it("does not miss a post published while GitHub is being asked", async () => {
    github.mockImplementationOnce(async () => {
      revalidatePublicContent("job", "second")
      return new Response(null, { status: 204 })
    })
    revalidatePublicContent("job", "first")
    await sendResponse()
    await sendResponse()
    expect(github).toHaveBeenCalledTimes(2)
  })

  it("ignores featured placements, which are not in the index", () => {
    revalidatePublicContent("featured")
    expect(after).not.toHaveBeenCalled()
  })

  it("does nothing without a token", () => {
    vi.stubEnv("SEMANTIC_INDEX_GITHUB_TOKEN", "")
    revalidatePublicContent("job", "ssc-cgl")
    expect(after).not.toHaveBeenCalled()
  })

  it("never breaks publishing outside a request, and works again inside the next one", async () => {
    after.mockImplementationOnce(() => {
      throw new Error("after was called outside a request scope")
    })
    expect(() => revalidatePublicContent("job", "from-a-script")).not.toThrow()
    revalidatePublicContent("job", "from-a-request")
    await sendResponse()
    expect(github).toHaveBeenCalledTimes(1)
  })

  it("logs why GitHub refused, without the token", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    github.mockResolvedValue(new Response(null, { status: 403 }))
    revalidatePublicContent("job", "ssc-cgl")
    await sendResponse()
    expect(log).toHaveBeenCalledWith(expect.stringContaining("the token lacks Actions"))
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-token")
  })
})
