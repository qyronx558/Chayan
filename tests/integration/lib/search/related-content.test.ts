import { beforeEach, describe, expect, it, vi } from "vitest"

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {} as Record<string, { findMany: ReturnType<typeof vi.fn> }>,
}))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

const createdAt = new Date("2026-12-10")
const fetchMock = vi.fn()

function serviceAnswers(...hits: { kind: string; id: string }[]) {
  fetchMock.mockResolvedValue(Response.json({ hits: hits.map((hit) => ({ ...hit, score: 1 })) }))
}

async function related(kind: "job" | "private_job", shownSlugs: string[] = []) {
  vi.resetModules()
  return (await import("@/lib/related-content")).relatedContent(kind, "current", shownSlugs)
}

beforeEach(() => {
  for (const model of ["job", "result", "privateJob", "company"]) prismaMock[model] = { findMany: vi.fn().mockResolvedValue([]) }
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  vi.stubEnv("SEMANTIC_SEARCH_URL", "https://search.test")
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("relatedContent", () => {
  it("mixes kinds in the service's order and reads approved posts only", async () => {
    serviceAnswers({ kind: "guide", id: "documents-for-government-job-applications" }, { kind: "job", id: "a" }, { kind: "result", id: "hidden" })
    prismaMock.job.findMany.mockResolvedValue([{ id: "a", title: "Railway", slug: "railway", createdAt }])
    const hits = await related("job")
    expect(hits.map((hit) => hit.href)).toEqual(["/docs/documents-for-government-job-applications", "/apply/railway"])
    expect(prismaMock.result.findMany.mock.calls[0][0].where).toMatchObject({ moderation: "APPROVED", id: { in: ["hidden"] } })
  })

  it("leaves out what the page already shows", async () => {
    serviceAnswers({ kind: "job", id: "a" }, { kind: "tool", id: "age-calculator" })
    prismaMock.job.findMany.mockResolvedValue([{ id: "a", title: "Railway", slug: "railway", createdAt }])
    expect((await related("job", ["railway"])).map((hit) => hit.href)).toEqual(["/tools/age-calculator"])
  })

  it("links to private jobs from private pages only", async () => {
    serviceAnswers()
    await related("job")
    await related("private_job")
    const [government, company] = fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.getAll("among"))
    expect(government).not.toContain("private_job")
    expect(company).toContain("private_job")
    expect(company).not.toContain("job")
  })

  it("shows nothing for a post the index does not know yet, and keeps using the service", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 404 }))
    vi.resetModules()
    const { relatedContent } = await import("@/lib/related-content")
    expect(await relatedContent("job", "new", [])).toEqual([])
    await relatedContent("job", "other", [])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each([
    ["is down", () => fetchMock.mockRejectedValue(new Error("refused"))],
    ["is not configured", () => vi.stubEnv("SEMANTIC_SEARCH_URL", "")],
    ["names a kind this site does not have", () => serviceAnswers({ kind: "video", id: "v" })],
  ])("shows nothing when the service %s", async (_, arrange) => {
    arrange()
    expect(await related("job")).toEqual([])
  })
})
