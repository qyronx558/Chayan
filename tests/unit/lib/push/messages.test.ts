import { describe, expect, it } from "vitest"
import { closingTitle, isNewsFor, messagesFor, type PushEvent } from "@/lib/push/messages"

const event = (key: string, over: Partial<PushEvent> = {}): PushEvent => ({
  key, targetId: "job-1", occurredAt: new Date("2026-12-10T00:00:00Z"), title: "Result is out", body: "SSC CGL 2026", path: "/result/ssc-cgl", ...over,
})

describe("messagesFor", () => {
  it("sends nothing without news", () => expect(messagesFor([])).toEqual([]))

  it("sends one message per event up to three, with a visit source on the link", () => {
    const messages = messagesFor([event("a"), event("b"), event("c")])
    expect(messages.map(({ tag }) => tag)).toEqual(["a", "b", "c"])
    expect(messages[0].path).toBe("/result/ssc-cgl?utm_source=push&utm_medium=notification")
  })

  it("combines four events into one summary", () => {
    const messages = messagesFor(["a", "b", "c", "d"].map((key) => event(key)))
    expect(messages).toHaveLength(1)
    expect(messages[0]).toMatchObject({ title: "4 updates for you", path: expect.stringMatching(/^\/following\?/) })
  })
})

describe("isNewsFor", () => {
  const follow = { createdAt: new Date("2026-12-10T00:00:00Z") }
  it("leaves out what was already on the page when the visitor followed it", () => {
    expect(isNewsFor(follow, event("a", { occurredAt: new Date("2026-12-09T23:59:59Z") }))).toBe(false)
    expect(isNewsFor(follow, event("a", { occurredAt: follow.createdAt }))).toBe(false)
    expect(isNewsFor(follow, event("a", { occurredAt: new Date("2026-12-10T00:00:01Z") }))).toBe(true)
  })
  it("always counts reminders", () => expect(isNewsFor(follow, event("a", { occurredAt: null }))).toBe(true))
})

describe("closingTitle", () => {
  it.each([[0, "Last day to apply"], [1, "Closes tomorrow"], [3, "Closes in 3 days"]])("%i days left: %s", (days, title) => expect(closingTitle(days)).toBe(title))
})
