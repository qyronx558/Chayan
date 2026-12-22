import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const QUERY = { q: "railwy bharti", kind: "job", sort: "relevance", since: new Date("2026-12-01"), openOnly: true, offset: 12, limit: 12 } as const
const ANSWER = { indexed_at: "2026-12-20T00:00:00Z", total: 1, facets: { job: 1 }, hits: [{ kind: "job", id: "a", score: 1.2, title: "x", url: "/x" }] }

const fetchMock = vi.fn()

async function freshClient() {
  vi.resetModules()
  return (await import("@/lib/semantic-search")).fetchSemanticRanking
}

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(Response.json(ANSWER))
  vi.stubGlobal("fetch", fetchMock)
  vi.stubEnv("SEMANTIC_SEARCH_URL", "https://search.test/")
  vi.stubEnv("SEMANTIC_SEARCH_KEY", "secret")
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("fetchSemanticRanking", () => {
  it("sends every filter and the key, and returns the ranking", async () => {
    const ranking = await (await freshClient())(QUERY)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(
      "https://search.test/v1/search?q=railwy+bharti&sort=relevance&offset=12&limit=12&kind=job&since=2026-12-01T00%3A00%3A00.000Z&open=true"
    )
    expect(init.headers).toEqual({ Authorization: "Bearer secret" })
    expect(ranking).toMatchObject({ indexedAt: new Date("2026-12-20"), total: 1, facets: { job: 1 } })
  })

  it("is off until an address is configured", async () => {
    vi.stubEnv("SEMANTIC_SEARCH_URL", "")
    expect(await (await freshClient())(QUERY)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ["an error status", () => Promise.resolve(new Response("", { status: 503 }))],
    ["a network failure", () => Promise.reject(new Error("refused"))],
  ])("stops asking for a while after %s", async (_, answer) => {
    vi.useFakeTimers()
    fetchMock.mockImplementationOnce(answer)
    const fetchRanking = await freshClient()
    expect(await fetchRanking(QUERY)).toBeNull()
    expect(await fetchRanking(QUERY)).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(30_001)
    expect(await fetchRanking(QUERY)).not.toBeNull()
    vi.useRealTimers()
  })
})
