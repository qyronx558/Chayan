import { beforeEach, describe, expect, it, vi } from "vitest"
import type { SemanticRanking } from "@/lib/semantic-search"

const MODELS = ["job", "privateJob", "result", "admitCard", "answerKey", "syllabus", "admission", "notification", "blogPost", "company"] as const
const { prismaMock, fetchSemanticRanking } = vi.hoisted(() => ({
  prismaMock: {} as Record<string, { findMany: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> }>,
  fetchSemanticRanking: vi.fn(),
}))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))
vi.mock("@/lib/semantic-search", () => ({ fetchSemanticRanking }))

const row = (id: string, title: string, extra = {}) => ({ id, title, slug: id, createdAt: new Date("2026-12-10"), ...extra })

function ranking(hits: SemanticRanking["hits"], extra: Partial<SemanticRanking> = {}): SemanticRanking {
  return { indexedAt: new Date("2026-12-20"), total: hits.length, facets: { job: hits.length }, hits, ...extra }
}

/** Rows by id for the ranked lookup, and rows published after the index was built. */
function storeJobs(indexed: object[], published: object[] = []) {
  prismaMock.job.findMany.mockImplementation(async ({ where }) => (where.id ? indexed : published))
}

async function search(options = {}) {
  vi.resetModules()
  const { runSearch } = await import("@/lib/search-engine")
  return runSearch({ q: "railway", ...options })
}

beforeEach(() => {
  for (const model of [...MODELS, "searchQuery", "department"]) {
    prismaMock[model] = { findMany: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({}) }
  }
  fetchSemanticRanking.mockReset()
})

describe("runSearch with the ranking service", () => {
  it("keeps the service's order and leaves out posts that are no longer public", async () => {
    fetchSemanticRanking.mockResolvedValue(
      ranking([{ kind: "job", id: "b", score: 2 }, { kind: "job", id: "hidden", score: 1.5 }, { kind: "job", id: "a", score: 1 }])
    )
    storeJobs([row("a", "Railway A"), row("b", "Railway B")])
    const result = await search()
    expect(result.hits.map((hit) => hit.id)).toEqual(["b", "a"])
    expect(prismaMock.job.findMany.mock.calls[0][0].where).toMatchObject({ moderation: "APPROVED", id: { in: ["b", "hidden", "a"] } })
  })

  it("puts matching posts published after the index was built first, once", async () => {
    fetchSemanticRanking.mockResolvedValue(ranking([{ kind: "job", id: "a", score: 2 }, { kind: "job", id: "new", score: 1 }]))
    storeJobs([row("a", "Railway A"), row("new", "Railway New")], [row("new", "Railway New"), row("other", "Bank Clerk")])
    const result = await search()
    expect(result.hits.map((hit) => hit.id)).toEqual(["new", "a"])
  })

  it("adds new posts to the first page only", async () => {
    fetchSemanticRanking.mockResolvedValue(ranking([{ kind: "job", id: "a", score: 2 }], { total: 40 }))
    storeJobs([row("a", "Railway A")], [row("new", "Railway New")])
    const result = await search({ page: 2 })
    expect(result.hits.map((hit) => hit.id)).toEqual(["a"])
    expect(result.hasMore).toBe(true)
  })

  it("applies the open-only and date filters to new posts too", async () => {
    fetchSemanticRanking.mockResolvedValue(ranking([]))
    storeJobs([], [row("undated", "Railway"), row("open", "Railway", { createdAt: new Date(), lastDate: new Date(Date.now() + 9e8) })])
    expect((await search({ openOnly: true })).hits.map((hit) => hit.id)).toEqual(["open"])
    expect((await search({ withinDays: 1 })).hits.map((hit) => hit.id)).toEqual(["open"])
  })

  it("uses the built-in search when the service does not answer", async () => {
    fetchSemanticRanking.mockResolvedValue(null)
    prismaMock.job.findMany.mockResolvedValue([row("a", "Railway A")])
    expect((await search({ kind: "job" })).hits.map((hit) => hit.id)).toEqual(["a"])
  })

  it("does not call the service without a query", async () => {
    await search({ q: "" })
    expect(fetchSemanticRanking).not.toHaveBeenCalled()
  })
})
