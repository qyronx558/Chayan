import { NextRequest } from "next/server"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/email", () => ({ sendNewsletterDigest: vi.fn() }))

import { PUT } from "@/app/api/push/follow/route"
import { buildDigestItems } from "@/lib/newsletter-digest"
import { prisma } from "@/lib/prisma"
import { deleteOldFollows, deliverEvents } from "@/lib/push/deliver"
import { closingSoon, recentNews } from "@/lib/push/events"
import type { SendOutcome, SendPush } from "@/lib/push/sender"
import { purgeExpiredContent } from "@/lib/retention"

/**
 * Follows and deliveries against a real, LOCAL Postgres with the migrations applied. It empties the
 * content tables, so it only runs on a database whose name contains "test".
 *   AGENT_TEST_DATABASE_URL=postgresql://...@localhost:5432/chayan_push_test npx vitest run tests/integration/push-local
 */
const DB = process.env.AGENT_TEST_DATABASE_URL
const isThrowaway = !!DB && /@(localhost|127\.0\.0\.1)(:\d+)?\/\w*test\w*(\?|$)/.test(DB)

const DAY = 86_400_000
const NOW = new Date("2026-12-28T06:00:00Z")
const daysFromNow = (days: number) => new Date(NOW.getTime() + days * DAY)
const keys = { p256dh: Buffer.alloc(65, 4).toString("base64url"), auth: Buffer.alloc(16, 1).toString("base64url") }
const phone = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`

const save = (name: string, jobIds: string[], examEventIds: string[] = [], endpoint = phone(name)) =>
  PUT(new NextRequest("https://example.com/api/push/follow", { method: "PUT", body: JSON.stringify({ subscription: { endpoint, keys }, jobIds, examEventIds }) }))

const sending = (outcome: SendOutcome = "sent") => vi.fn<SendPush>(async () => outcome)
const follows = () => prisma.pushFollow.findMany({ select: { jobId: true, examEventId: true, createdAt: true } })

let category: { id: string }
let department: { id: string }

const createJob = (slug: string, over: object = {}) => prisma.job.create({ data: { title: slug, slug, departmentId: department.id, categoryId: category.id, ...over } })
const createResult = (slug: string, jobId: string, over: object = {}) =>
  prisma.result.create({ data: { title: slug, slug, jobId, departmentId: department.id, categoryId: category.id, createdAt: NOW, ...over } })

/** A phone that followed the job a month ago. */
async function follower(name: string, jobId: string) {
  await save(name, [jobId])
  await prisma.pushFollow.updateMany({ data: { createdAt: daysFromNow(-30) } })
}

describe.skipIf(!isThrowaway)("push alerts on Postgres", () => {
  beforeEach(async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "local")
    await prisma.pushDevice.deleteMany()
    await prisma.result.deleteMany()
    await prisma.job.deleteMany()
    await prisma.exam.deleteMany()
    category = await prisma.category.upsert({ where: { slug: "push" }, create: { name: "Push", slug: "push" }, update: {} })
    department = await prisma.department.upsert({ where: { slug: "push" }, create: { name: "Push", slug: "push" }, update: {} })
  })
  afterAll(() => prisma.$disconnect())

  const createExam = () =>
    prisma.exam.create({
      data: { name: "SSC CGL", slug: "ssc-cgl", categoryId: category.id, events: { create: { kind: "RESULT", slug: "ssc-cgl-result", title: "SSC CGL result", cycleYear: 2026, officialSite: "https://ssc.gov.in", published: true } } },
      include: { events: true },
    })

  describe("saving follows", () => {
    it("adds, keeps and removes follows so they match the list", async () => {
      const [first, second] = [await createJob("first"), await createJob("second")]
      const exam = (await createExam()).events[0]
      await save("a", [first.id], [exam.id])
      const before = await follows()
      expect(before).toHaveLength(2)

      const response = await save("a", [first.id, second.id])
      expect(await response.json()).toMatchObject({ success: true, data: { examEventIds: [] } })
      const after = await follows()
      expect(after.map((follow) => follow.jobId).sort()).toEqual([first.id, second.id].sort())
      expect(after.find((follow) => follow.jobId === first.id)!.createdAt).toEqual(before.find((follow) => follow.jobId)!.createdAt)
    })

    it("removes the last job but keeps the exam", async () => {
      const job = await createJob("only")
      const exam = (await createExam()).events[0]
      await save("a", [job.id], [exam.id])
      await save("a", [], [exam.id])
      expect((await follows()).map((follow) => follow.examEventId)).toEqual([exam.id])
    })

    it("forgets the device when nothing is left", async () => {
      await save("a", [(await createJob("only")).id])
      expect((await save("a", [])).status).toBe(200)
      expect(await prisma.pushDevice.count()).toBe(0)
    })

    it("ignores posts that are unknown or waiting for review", async () => {
      const waiting = await createJob("waiting", { moderation: "PENDING" })
      expect((await (await save("a", [waiting.id, "missing"])).json()).data).toEqual({ jobIds: [], examEventIds: [] })
    })

    it("refuses addresses that are not a push service, and more than 50 follows", async () => {
      expect((await save("a", [], [], "https://169.254.169.254/latest")).status).toBe(400)
      expect((await save("a", Array(30).fill("x"), Array(21).fill("y"))).status).toBe(400)
    })

    it("does not exist where the feature is off", async () => {
      vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production")
      expect((await save("a", [])).status).toBe(404)
    })

    it("saves one follow when the same phone saves twice at once", async () => {
      const job = await createJob("only")
      await save("a", [job.id])
      await Promise.all([save("a", [job.id]), save("a", [job.id])])
      expect(await follows()).toHaveLength(1)
    })
  })

  describe("sending", () => {
    it("tells followers about an approved result once, even when two runs overlap", async () => {
      const job = await createJob("cgl")
      await follower("a", job.id)
      await createResult("cgl-result", job.id)
      const send = sending()
      const news = await recentNews(NOW)
      await Promise.all([deliverEvents(news, send), deliverEvents(news, send)])
      await deliverEvents(await recentNews(NOW), send)
      expect(send).toHaveBeenCalledTimes(1)
      expect(send.mock.calls[0][1]).toMatchObject({ title: "Result is out", body: "cgl-result", path: expect.stringContaining("/result/cgl-result") })
    })

    it("says nothing about posts in review, old posts, or posts from before the follow", async () => {
      const job = await createJob("cgl")
      await follower("a", job.id)
      await createResult("in-review", job.id, { moderation: "PENDING" })
      await createResult("old", job.id, { createdAt: daysFromNow(-8) })
      expect(await recentNews(NOW)).toEqual([])

      await createResult("seen", job.id, { createdAt: daysFromNow(-1) })
      await prisma.pushFollow.updateMany({ data: { createdAt: NOW } })
      const send = sending()
      await deliverEvents(await recentNews(NOW), send)
      expect(send).not.toHaveBeenCalled()
    })

    it("announces a post when it is approved, not when it was written", async () => {
      const job = await createJob("cgl")
      await follower("a", job.id)
      await createResult("late", job.id, { createdAt: daysFromNow(-20), reviewedAt: NOW })
      expect(await recentNews(NOW)).toHaveLength(1)
    })

    it("tells followers about changed dates and released exams", async () => {
      const job = await createJob("cgl")
      const exam = (await createExam()).events[0]
      await save("a", [job.id], [exam.id])
      await prisma.pushFollow.updateMany({ data: { createdAt: daysFromNow(-30) } })
      await prisma.jobUpdate.create({ data: { jobId: job.id, summary: "Last date changed.", createdAt: NOW } })
      await prisma.examEvent.update({ where: { id: exam.id }, data: { releasedAt: NOW } })
      const send = sending()
      expect(await deliverEvents(await recentNews(NOW), send)).toEqual({ sent: 2, gone: 0, failed: 0 })
      expect(send.mock.calls.map(([, message]) => message.title).sort()).toEqual(["Details changed", "Result is out"])
    })

    it("reminds once per last date, from three days before until the last day", async () => {
      const today = Date.parse("2026-12-28T00:00:00Z")
      const closing = (days: number) => ({ lastDate: new Date(today + days * DAY) })
      const jobs = [await createJob("today", closing(0)), await createJob("in-three", closing(3)), await createJob("in-four", closing(4)), await createJob("closed", closing(-1))]
      await save("a", jobs.map((job) => job.id))
      const reminders = await closingSoon(NOW)
      expect(reminders.map(({ title }) => title).sort()).toEqual(["Closes in 3 days", "Last day to apply"])
      const send = sending()
      await deliverEvents(reminders, send)
      await deliverEvents(await closingSoon(daysFromNow(0)), send)
      expect(send).toHaveBeenCalledTimes(2)
    })

    it("tries again after a temporary failure and forgets a phone that is gone", async () => {
      const job = await createJob("cgl")
      await follower("a", job.id)
      await createResult("cgl-result", job.id)
      const news = await recentNews(NOW)
      expect(await deliverEvents(news, sending("failed"))).toMatchObject({ failed: 1 })
      expect(await deliverEvents(news, sending("sent"))).toMatchObject({ sent: 1 })
      await createResult("cgl-final-result", job.id)
      expect(await deliverEvents(await recentNews(NOW), sending("gone"))).toMatchObject({ gone: 1 })
      expect(await prisma.pushDevice.count()).toBe(0)
    })

    it("reaches every follower when there are more than one batch", async () => {
      const job = await createJob("cgl")
      await prisma.pushDevice.createMany({ data: Array.from({ length: 120 }, (_, i) => ({ id: `device-${i}`, endpoint: phone(`${i}`), ...keys })) })
      await prisma.pushFollow.createMany({ data: Array.from({ length: 120 }, (_, i) => ({ deviceId: `device-${i}`, jobId: job.id, createdAt: daysFromNow(-30) })) })
      await createResult("cgl-result", job.id)
      const send = sending()
      await deliverEvents(await recentNews(NOW), send)
      expect(new Set(send.mock.calls.map(([address]) => address.endpoint)).size).toBe(120)
      expect(send).toHaveBeenCalledTimes(120)
    })
  })

  it("keeps a followed job through the cleanup and drops it after the follow ends", async () => {
    const expired = { status: "EXPIRED", lastDate: daysFromNow(-90) }
    const followed = await createJob("followed", expired)
    await createJob("unfollowed", expired)
    await save("a", [followed.id])
    const purge = () => purgeExpiredContent({ jobGraceDays: 30, privateJobGraceDays: 30, now: NOW })
    expect((await purge()).slugs.job).toEqual(["unfollowed"])
    await prisma.pushFollow.updateMany({ data: { createdAt: daysFromNow(-549) } })
    await deleteOldFollows(NOW)
    expect(await prisma.pushDevice.count()).toBe(0)
    expect((await purge()).slugs.job).toEqual(["followed"])
  })

  it("leaves posts in review out of the newsletter", async () => {
    const job = await createJob("open", { createdAt: NOW })
    await createJob("in-review", { createdAt: NOW, moderation: "PENDING" })
    await createResult("result-in-review", job.id, { moderation: "PENDING" })
    expect((await buildDigestItems(daysFromNow(-1))).map(({ title }) => title)).toEqual(["open"])
  })
})
