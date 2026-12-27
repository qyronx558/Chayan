import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/cache", () => ({ revalidatePublicContent: vi.fn(), revalidateLocationPages: vi.fn() }))

import { deleteOldActions, deletePost, undoAction, undoRun, unpublishPost, updatePost } from "@/lib/agents/operator"
import { markJudged, postsToJudge } from "@/lib/agents/unjudged-posts"
import { examStage } from "@/lib/exams/stage"
import { markReleased, startNextCycles } from "@/lib/exams/releases"
import { recordSourceHealth } from "@/lib/ingest/run-records"
import { ingestPostSchema, type LlmExtraction } from "@/lib/ingest/schema"
import { ingestBatch } from "@/lib/ingest/service"
import { closingSoonSlugs, expireJobs } from "@/lib/jobs/lifecycle"
import { prisma } from "@/lib/prisma"
import { NOTICE_TEXT, extraction } from "../../unit/lib/ingest/fixtures"

/**
 * The agents' writes against a real, LOCAL Postgres with the migrations applied. It empties the
 * content tables, so it only runs on a database whose name contains "test".
 *   AGENT_TEST_DATABASE_URL=postgresql://...@localhost:5432/chayan_agent_test npx vitest run tests/integration/agents-local
 */
const DB = process.env.AGENT_TEST_DATABASE_URL
const isThrowaway = !!DB && /@(localhost|127\.0\.0\.1)(:\d+)?\/\w*test\w*(\?|$)/.test(DB)

const NOW = new Date("2026-11-14T06:00:00Z")
const NOTICE_URL = "https://cdn.s3waas.gov.in/s3abc/uploads/2026/11/dhs.pdf"
const run = { runId: "test-run", agent: "test" }

function notice(facts: Partial<LlmExtraction> = {}, over: Record<string, unknown> = {}) {
  return ingestPostSchema.parse({
    sourceId: "nic:bihar/patna",
    sourceUrl: NOTICE_URL,
    officialNotification: NOTICE_URL,
    level: "STATE",
    state: "Bihar",
    allowHosts: ["s3waas.gov.in"],
    sourceText: NOTICE_TEXT,
    extraction: extraction(facts),
    confirmed: true,
    ...over,
  })
}

const publishJob = async () => (await ingestBatch([notice()], NOW, "publish-run"))[0]
const jobRow = (id: string) => prisma.job.findUniqueOrThrow({ where: { id } })

describe.skipIf(!isThrowaway)("agents on Postgres", () => {
  beforeAll(async () => {
    const settings = { autoApprove: true, autoApproveDailyCap: 50, minScore: 60, minConfidence: 0.5 }
    await prisma.ingestSettings.upsert({ where: { id: "default" }, create: { id: "default", ...settings }, update: settings })
  })
  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE "AgentAction", "SourceHealth", "FollowUpWatch", "JobUpdate", "IngestItem", "ExamRelease", "ExamEvent", "Exam", "Result", "Job", "Category", "Department" CASCADE`
    await prisma.category.create({ data: { name: "Medical", slug: "medical" } })
    await prisma.state.upsert({ where: { name: "Bihar" }, create: { name: "Bihar", slug: "bihar" }, update: {} })
  })
  afterAll(() => prisma.$disconnect())

  it("publishes a confirmed notice and opens a watch for its result", async () => {
    const result = await publishJob()
    expect(result).toMatchObject({ status: "POSTED", moderation: "APPROVED" })
    const job = await jobRow(result.entityId!)
    expect(job).toMatchObject({ applyMode: "OFFLINE", totalVacancies: 25, officialNotification: NOTICE_URL })
    expect(await prisma.followUpWatch.count({ where: { jobId: job.id, stage: "RESULT" } })).toBe(1)
    expect(await prisma.agentAction.count({ where: { runId: "publish-run", kind: "CREATE" } })).toBe(1)
  })

  it("keeps an unconfirmed notice for review", async () => {
    const [result] = await ingestBatch([notice({}, { confirmed: false })], NOW)
    expect(result.moderation).toBe("PENDING")
  })

  it("does not publish the same notice twice", async () => {
    await publishJob()
    expect((await publishJob()).status).toBe("DUPLICATE")
    expect(await prisma.job.count()).toBe(1)
  })

  it("moves the last date of the original job on an extension, and undo restores it", async () => {
    const { entityId } = await publishJob()
    const sourceText = `${NOTICE_TEXT}\nThe last date is extended to 15/12/2026.`
    const extended = notice(
      { noticeType: "extension", lastDate: "2026-12-15", evidence: { ...extraction().evidence, lastDate: "The last date is extended to 15/12/2026" } },
      { sourceUrl: `${NOTICE_URL}?extension`, officialNotification: `${NOTICE_URL}?extension`, sourceText },
    )
    await ingestBatch([extended], NOW, "extension-run")
    expect(await prisma.job.count()).toBe(1)
    expect((await jobRow(entityId!)).lastDate).toEqual(new Date("2026-12-15"))
    expect(await prisma.jobUpdate.count({ where: { jobId: entityId } })).toBe(1)

    await undoRun("extension-run")
    expect((await jobRow(entityId!)).lastDate).toEqual(new Date("2026-11-30"))
  })

  it("brings back exactly what an update, unpublish and delete changed", async () => {
    const { entityId } = await publishJob()
    const ref = { entity: "Job" as const, id: entityId! }
    const comparable = async () => {
      const { updatedAt: _updatedAt, ...row } = await jobRow(ref.id)
      return row
    }
    const original = await comparable()
    await updatePost(run, ref, { totalVacancies: 99, lastDate: null, officialLinks: [{ role: "apply", label: "", url: "https://x.gov.in/apply" }] }, "test")
    await unpublishPost(run, ref, "test")
    expect(await jobRow(ref.id)).toMatchObject({ totalVacancies: 99, lastDate: null, moderation: "REJECTED" })
    expect((await deletePost(run, ref, "test")).kind).toBe("DELETE")
    expect(await prisma.job.count()).toBe(0)

    await undoRun(run.runId)
    expect(await comparable()).toEqual(original)
  })

  it("only unpublishes a post that something depends on", async () => {
    const { entityId } = await publishJob()
    const { departmentId, categoryId, createdById } = await jobRow(entityId!)
    await prisma.result.create({ data: { title: "Staff Nurse result", slug: "staff-nurse-result", jobId: entityId, departmentId, categoryId, createdById } as never })
    expect((await deletePost(run, { entity: "Job", id: entityId! }, "test")).kind).toBe("UNPUBLISH")
    expect((await jobRow(entityId!)).moderation).toBe("REJECTED")
  })

  it("undoes an action once, even when asked twice at the same time", async () => {
    const { entityId } = await publishJob()
    await updatePost(run, { entity: "Job", id: entityId! }, { totalVacancies: 1 }, "test")
    const { id } = await prisma.agentAction.findFirstOrThrow({ where: { runId: run.runId } })
    const outcomes = await Promise.allSettled([undoAction(id), undoAction(id), undoAction(id)])
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1)
  })

  it("deletes copies older than 90 days only", async () => {
    const action = { ...run, kind: "UPDATE" as const, entity: "Job", entityId: "x", slug: "x", reason: "test" }
    await prisma.agentAction.createMany({ data: [{ ...action, createdAt: new Date("2026-08-01") }, { ...action, createdAt: new Date("2026-11-01") }] })
    expect(await deleteOldActions(NOW)).toBe(1)
  })

  it("closes a job after its last date and names it for its page refresh", async () => {
    const { slug } = await publishJob()
    expect(await closingSoonSlugs(new Date("2026-11-30"))).toEqual([slug])
    expect(await expireJobs(new Date("2026-11-30"))).toEqual([])
    expect(await expireJobs(new Date("2026-12-01"))).toEqual([slug])
  })

  it("hands each live bot post to the clean-up once", async () => {
    const { entityId } = await publishJob()
    const waiting = await postsToJudge(10)
    expect(waiting).toMatchObject([{ entity: "Job", id: entityId, section: "Open government jobs" }])
    expect(waiting[0].overview).toContain("Staff Nurses")
    await markJudged(waiting)
    expect(await postsToJudge(10)).toEqual([])
  })

  it("counts failed checks in a row and starts again after a success", async () => {
    const check = (error: string | null) => recordSourceHealth([{ sourceId: "ssc", error, hasNews: false }], NOW)
    await check("HTTP 503")
    await check("HTTP 503")
    const failing = await prisma.sourceHealth.findUniqueOrThrow({ where: { sourceId: "ssc" } })
    expect(failing).toMatchObject({ failures: 2, lastOkAt: null, lastCheckedAt: NOW })
    await check(null)
    expect(await prisma.sourceHealth.findUniqueOrThrow({ where: { sourceId: "ssc" } })).toMatchObject({ failures: 0, lastOkAt: NOW, lastError: null })
  })

  it("switches an exam page to released, then starts the next year", async () => {
    const category = await prisma.category.findFirstOrThrow()
    const exam = await prisma.exam.create({ data: { name: "Bihar Board 10th", slug: "bihar-board-10th", categoryId: category.id } })
    const event = await prisma.examEvent.create({
      data: { examId: exam.id, kind: "RESULT", slug: "bihar-board-10th-result", title: "Bihar Board 10th result", cycleYear: 2027, officialSite: "https://biharboardonline.bihar.gov.in/", published: true },
    })
    const released = { kind: "results" as const, title: "Bihar Board 10th Result 2027", url: "https://biharboardonline.bihar.gov.in/result" }
    expect(await markReleased({ ...released, title: "Bihar Board 12th Result 2027" }, NOW)).toBeNull()
    expect(await markReleased({ ...released, title: "Bihar Board 10th Result 2026" }, NOW)).toBeNull()
    expect(await markReleased(released, new Date("2027-03-29"))).toBe(event.slug)
    const facts = await prisma.examEvent.findUniqueOrThrow({ where: { id: event.id }, include: { releases: true } })
    expect(examStage(facts, new Date("2027-03-30")).kind).toBe("released")

    await startNextCycles(new Date("2027-07-01"))
    const next = await prisma.examEvent.findUniqueOrThrow({ where: { id: event.id }, include: { releases: true } })
    expect(next).toMatchObject({ cycleYear: 2028, releasedAt: null })
    expect(next.releases).toMatchObject([{ year: 2027, sources: [released.url] }])
  })
})
